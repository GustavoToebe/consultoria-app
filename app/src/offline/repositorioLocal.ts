import type { AnamneseDetalhe, EtapaRegistrada, OrigemDaReferencia, Atualizacao, RespostasAtualizacao, DemonstracaoDoAluno, DiaDeTreino, DietaDoAluno, MobilidadeDoAluno, PainelAluno, RefeicaoMarcada, RefeicaoDoDiaMarcado, MarcacaoDoDiaEnvio, MarcacaoDeAgua, PreferenciaDeAgua, RegistroEnvio, RegistroAguaEnvio, RegistroMobilidadeEnvio, RegistroNotaEnvio, RegistroSessaoConcluidaEnvio, RegistroCardio, TipoDeRegistroDeCardio, Cardio, DorRelatada } from '../api/tipos';
import type { MidiaPendente } from '../dominio/midiaDoTreino';
import type { TimerDoBloco } from '../dominio/cardio';
import { chaveDoCardio } from '../dominio/registroDeCardio';
import { chaveDaNota, type UltimaNota } from '../dominio/notaDoExercicio';
import type { ListaDeComprasSalva } from '../dominio/listaDeComprasDoAluno';
import { aplicarRascunho, podarRascunhos, semRascunhosDaSerie, type MudancaDoRascunho, type RascunhosDeSerie } from '../dominio/rascunhoDaSerie';
import { cargaDasPlacas, pesoEfetivoDaPlaca } from '../dominio/cargaEmPlacas';
import { somaDaCargaExtra, type CargaExtra } from '../dominio/unidadeDeCarga';
import { montagemDaSerie, type MontagemDoAparelho } from '../dominio/aparelho';
import { lerAparelhosLocais, reenviarAparelhos, type AparelhoLocal } from '../dominio/aparelhoSincronizado';
import { RECUSA_DE_PASTA_CONCLUIDA, RECUSA_SEM_SERIES } from '../dominio/planoConcluido';
import { ocupadoAte } from '../plataforma/ocupado';
import type { ChaveValor } from './armazenamento';
import { pacoteNoFormatoAtual } from './formatoDoPacote';
import { lerPlacasSalvas, type PlacasSalvas } from './placasDoAluno';

/**
 * Dados do aluno no aparelho, separados por usuário: trocar de conta não mistura nada.
 * Plano = só leitura (pacote baixado); registro de série = escrito aqui e enviado depois.
 *
 * Duas implementações com o mesmo contrato (os testes rodam a mesma bateria nas duas):
 * - `RepositorioSqlite` (celular): um banco SQLite por usuário, registro em tabela com chave única.
 * - `RepositorioChaveValor` (web): AsyncStorage/localStorage com prefixo `treinos:<usuarioId>:`. O SQLite na web
 *   exige cabeçalhos COOP/COEP e WASM, por isso fica só no celular.
 */

/** LOCAL = no aparelho, aguardando envio; ENVIADO = o servidor aceitou; FALHOU = recusado (com motivo). */
export type SituacaoLocal = 'LOCAL' | 'ENVIADO' | 'FALHOU';

export interface RegistroLocal {
  id: string;
  planoVersaoId: string;
  sessaoUid: string;
  exercicioUid: string;
  serieUid: string;
  /** Exercício da biblioteca (para sugerir a carga da próxima vez). */
  exercicioId: string | null;
  /** Série de carga de trabalho (WS). */
  trabalho: boolean;
  data: string;
  carga: number | null;
  repeticoes: number | null;
  concluida: boolean;
  observacao: string | null;
  /**
   * Etapas da série (Cluster, Rest-pause; `dominio/etapas`), trocadas inteiras a cada gravação. Nulo nas séries sem
   * etapas e no registro antigo, só com o total.
   */
  etapas: EtapaRegistrada[] | null;
  /** Referência da carga congelada na primeira etapa registrada (não muda depois). */
  referenciaCarga: number | null;
  referenciaOrigem: OrigemDaReferencia | null;
  /**
   * Série feita em placas (`dominio/cargaEmPlacas`): quantas e o peso da placa NAQUELE registro; `carga` continua em kg
   * (placas × peso). As duas ou nenhuma (`registroComPlacas`); ausentes (registro antigo, quem não as conhece) = em kg.
   */
  placas?: number | null;
  pesoDaPlacaKg?: number | null;
  /**
   * Carga extra (`dominio/unidadeDeCarga`): base e adicional como digitados; `carga` continua em kg (a soma). Em placas a
   * base são elas; em série com etapas cada etapa leva a sua (`registroComPlacas` descarta o que o servidor recusaria).
   * Ausente/nulo = carga simples.
   */
  cargaExtra?: CargaExtra | null;
  /** Cópia do aparelho, ajustes e anilhas do dia (`dominio/aparelho`); sem etapas, e anilhas só com a carga igual ao total. */
  montagem?: MontagemDoAparelho | null;
  /** Instante da última mudança no aparelho (ISO); é o que decide o mais novo no servidor. */
  alteradoEm: string;
  situacao: SituacaoLocal;
  motivo: string | null;
}

export type DadosRegistro = Omit<RegistroLocal, 'id' | 'alteradoEm' | 'situacao' | 'motivo'>;

/**
 * Placas só valem juntas e onde o servidor as aceita (série sem etapas, exercício com id: D3 e D7 do plano das placas);
 * sem placas as duas ficam nulas (volta a kg), e placas sem peso contam o padrão (5 kg). A carga não é recalculada: é da tela;
 * se ela não bate com placas × peso (o servidor recusaria), grava em kg.
 */
export function registroComPlacas<T extends DadosRegistro>(
  dados: T,
): T & { placas: number | null; pesoDaPlacaKg: number | null; cargaExtra: CargaExtra | null; montagem: MontagemDoAparelho | null } {
  // Carga extra: só com a carga igual à soma e sem etapas (nelas a composição é de cada etapa); senão volta à carga simples.
  const comExtra = !dados.etapas && dados.cargaExtra != null && dados.carga != null && somaDaCargaExtra(dados.cargaExtra) === dados.carga;
  // Com anilhas por cima das placas, quem confere com `placas × peso` é a base, em kg.
  const dasPlacas = comExtra ? (dados.cargaExtra!.base.unidade === 'kg' ? dados.cargaExtra!.base.valor : null) : dados.carga;
  const emPlacas = dados.placas != null && !dados.etapas && !!dados.exercicioId && cargaDasPlacas(dados.placas, dados.pesoDaPlacaKg) === dasPlacas;
  // Com etapas, quem confere a montagem com as cargas delas é `dominio/etapas.montagemDasEtapas`, que sabe quantas faltam.
  const montagem = dados.etapas ? (dados.montagem ?? null) : montagemDaSerie(dados.montagem, { carga: dados.carga, semAnilhas: emPlacas || comExtra });
  return { ...dados, placas: emPlacas ? dados.placas! : null, pesoDaPlacaKg: emPlacas ? pesoEfetivoDaPlaca(dados.pesoDaPlacaKg) : null, cargaExtra: comExtra ? dados.cargaExtra! : null, montagem };
}

/**
 * Item da mobilidade marcado (ou desmarcado) no aparelho. Entra na mesma fila de envio das séries (mesmo repositório,
 * mesmo sincronizador, mesma retenção), mas num depósito próprio: o que lê `registros` como treino (cargas, frequência,
 * histórico) não vê isto. Desmarcar é o mesmo registro com `feito = false`.
 */
export interface RegistroMobilidadeLocal {
  id: string;
  planoVersaoId: string;
  secaoUid: string;
  itemUid: string;
  data: string;
  feito: boolean;
  /** Instante da última mudança no aparelho (ISO); decide o mais novo no servidor. */
  alteradoEm: string;
  situacao: SituacaoLocal;
  motivo: string | null;
}

export type DadosMobilidade = Omit<RegistroMobilidadeLocal, 'id' | 'alteradoEm' | 'situacao' | 'motivo'>;

/**
 * Treino concluído (ou reaberto) no aparelho. Mesma fila de envio, depósito próprio (como a mobilidade). Reabrir é o
 * MESMO registro com `concluida = false`, `resultado` e `duracaoSegundos` nulos (nome, esforço, início e comentário ficam). A chave
 * natural é versão + sessão + dia. O `comentario` é dado do aluno: nunca em log, mensagem de erro nem console.
 */
export interface RegistroSessaoConcluidaLocal {
  id: string;
  planoVersaoId: string;
  sessaoUid: string;
  data: string;
  concluida: boolean;
  resultado: 'COMPLETA' | 'PARCIAL' | null;
  duracaoSegundos: number | null;
  comentario: string | null;
  /** Nome editado do treino (≤ 120); nulo = o da sessão. */
  nome: string | null;
  /** Instante ISO do início (editável na conclusão); nulo = não informado. */
  inicioEm: string | null;
  /** Esforço de 0 a 10; nulo = não informou. */
  esforco: number | null;
  /** Sessão só-guia concluída sem série (não vai no envio: o servidor decide o dele). Ausente = falso. */
  soGuia?: boolean;
  /** Instante da última mudança no aparelho (ISO); decide o mais novo no servidor. */
  alteradoEm: string;
  situacao: SituacaoLocal;
  motivo: string | null;
}

/** `nome`, `inicioEm` e `esforco` ausentes valem nulo (quem não os conhece continua gravando como antes). */
export type DadosSessaoConcluida = Omit<RegistroSessaoConcluidaLocal, 'id' | 'alteradoEm' | 'situacao' | 'motivo' | 'nome' | 'inicioEm' | 'esforco'> &
  Partial<Pick<RegistroSessaoConcluidaLocal, 'nome' | 'inicioEm' | 'esforco'>>;

/**
 * Nota de um exercício num dia (D5). Mesma fila de envio, depósito próprio. A chave natural é versão + exercício do plano +
 * dia; `texto` nulo é a nota apagada (vai ao servidor para apagar lá também). O texto é dado do aluno: nunca em log.
 */
export interface RegistroNotaLocal {
  id: string;
  planoVersaoId: string;
  sessaoUid: string;
  exercicioUid: string;
  /** Exercício da biblioteca do dia (a alternativa, se trocado); casa o "Última vez". */
  exercicioId: string | null;
  data: string;
  texto: string | null;
  alteradoEm: string;
  situacao: SituacaoLocal;
  motivo: string | null;
}

export type DadosNota = Omit<RegistroNotaLocal, 'id' | 'alteradoEm' | 'situacao' | 'motivo'>;

/**
 * Registro do cardio no aparelho (docs/planos/cardio-registro-e-imagem.md). Mesma fila de envio, depósito próprio.
 * Do plano: um por série e dia; avulso: pelo `id`. Excluir é `removido`, nunca apagar. Batimento e calorias **não** são
 * guardados enquanto `BATIMENTO_E_CALORIAS_LIBERADOS` for falso (D15).
 * shortcut: ao liberar, acrescentar os dois aqui, no SQLite, em `registroDeCardioLocal` e em `paraEnvioCardio`.
 */
export interface RegistroCardioLocal {
  id: string;
  data: string;
  tipo: TipoDeRegistroDeCardio;
  planoVersaoId: string | null;
  sessaoUid: string | null;
  exercicioUid: string | null;
  serieUid: string | null;
  exercicioId: string | null;
  duracaoSeg: number;
  distanciaM: number | null;
  inclinacao: number | null;
  nivel: number | null;
  andares: number | null;
  esforco: number | null;
  removido: boolean;
  /** Instante da última mudança no aparelho (ISO); decide o mais novo no servidor. */
  alteradoEm: string;
  situacao: SituacaoLocal;
  motivo: string | null;
}

/**
 * Criar, corrigir ou remover (`removido`). `id`: o do avulso que se corrige (inclusive o que só o servidor tem).
 * `alteradoEm`: o do registro que se corrige, para a mudança sair sempre mais nova que ele.
 */
export type DadosCardio = Pick<RegistroCardio, 'data' | 'tipo' | 'duracaoSeg'> &
  Partial<Pick<RegistroCardio, 'id' | 'planoVersaoId' | 'sessaoUid' | 'exercicioUid' | 'serieUid' | 'exercicioId' | 'distanciaM' | 'inclinacao' | 'nivel' | 'andares' | 'esforco' | 'removido'>> &
  { alteradoEm?: string };

/** O registro a gravar. Campo a campo: nada que venha a mais em `dados` entra no aparelho. */
export function registroDeCardioLocal(
  dados: DadosCardio,
  anterior: Pick<RegistroCardioLocal, 'id' | 'alteradoEm'> | null,
  novoId: () => string,
  agora: Date,
): RegistroCardioLocal {
  return {
    id: anterior?.id ?? dados.id ?? novoId(),
    data: dados.data,
    tipo: dados.tipo,
    planoVersaoId: dados.planoVersaoId ?? null,
    sessaoUid: dados.sessaoUid ?? null,
    exercicioUid: dados.exercicioUid ?? null,
    serieUid: dados.serieUid ?? null,
    exercicioId: dados.exercicioId ?? null,
    duracaoSeg: dados.duracaoSeg,
    distanciaM: dados.distanciaM ?? null,
    inclinacao: dados.inclinacao ?? null,
    nivel: dados.nivel ?? null,
    andares: dados.andares ?? null,
    esforco: dados.esforco ?? null,
    removido: dados.removido ?? false,
    alteradoEm: proximoInstante(new Date(proximoInstante(agora, anterior?.alteradoEm)), dados.alteradoEm),
    situacao: 'LOCAL',
    motivo: null,
  };
}

/** Onde procurar o anterior: do plano pela série e dia; avulso pelo `id` (sem `id` é sempre novo). */
export const chaveDosDadosDoCardio = (dados: DadosCardio) =>
  chaveDoCardio({ ...dados, id: dados.id ?? '' });

/**
 * O cronômetro em andamento (um por vez, D7). Só no aparelho: não é fila e sai no "Sair" e na sessão recusada.
 * `data` é a da sessão aberta na tela (plano) ou a do começo (avulso), D8.
 */
export interface CardioEmAndamento {
  /** O do registro que sai dele, criado ao começar: gravar de novo atualiza em vez de duplicar. Ausente no guardado antes disso. */
  id?: string;
  data: string;
  tipo: TipoDeRegistroDeCardio | null;
  planoVersaoId?: string | null;
  sessaoUid?: string | null;
  exercicioUid?: string | null;
  serieUid?: string | null;
  exercicioId?: string | null;
  /** A prescrição do bloco, para refazer as fases do intervalado mesmo que o plano mude; ausente no avulso. */
  cardio?: Cardio | null;
  timer: TimerDoBloco;
  /** O instante em que o aluno tocou em "Começar" (`timer.inicioEm` anda com as pausas); ausente no guardado antes disso. */
  comecouEm?: number;
  /** Meta de tempo do cardio por conta própria, em segundos. Só daqui: não vai à API. */
  metaSeg?: number | null;
  /** O aviso da meta já foi dado: reabrir a tela não vibra de novo. */
  avisouMeta?: boolean;
}

/** Dados de uma mídia nova na fila; o resto (id, estado, tentativas, datas) nasce no repositório. */
export type DadosMidia = Pick<MidiaPendente, 'sessaoConcluidaId' | 'tipo' | 'uriLocal' | 'tamanho' | 'duracaoSegundos'>;

/** O que a fila de envio muda num item: o resto só muda por `reenviarMidia`/`removerMidia`. */
export type MudancaDaMidia = Partial<Pick<MidiaPendente, 'estado' | 'tentativas' | 'proximaTentativaEm' | 'motivo'>>;

/**
 * Água marcada no dia (em mililitros). Mesma fila de envio, depósito próprio (como a mobilidade). Um registro por dia:
 * somar ou remover uma marcação é o MESMO registro com a lista nova, e zero é zero. `registros` nulo = dia gravado antes
 * das marcações (18/12): vai ao servidor só com o total, sem mexer nas marcações dele.
 */
export interface RegistroAguaLocal {
  id: string;
  data: string;
  aguaMl: number;
  registros: MarcacaoDeAgua[] | null;
  /** Instante da última mudança no aparelho (ISO); decide o mais novo no servidor. */
  alteradoEm: string;
  situacao: SituacaoLocal;
  motivo: string | null;
}

export type DadosAgua = Pick<RegistroAguaLocal, 'data' | 'aguaMl'> & { registros?: MarcacaoDeAgua[] | null };

/** Recipientes e meta da água no aparelho (uma por aluno, sem id), como a preferência de marcação. ENVIADO = igual ao servidor. */
export interface PreferenciaDeAguaLocal extends PreferenciaDeAgua {
  alteradoEm: string;
  situacao: 'LOCAL' | 'ENVIADO';
}

/**
 * Refeições marcadas no dia (marcação da dieta): o dia inteiro é UM registro, na mesma fila de envio, depósito próprio
 * (como a água). Regravar o dia é o MESMO registro (mesmo id) com as refeições marcadas novas. O conteúdo nunca vai a log.
 */
export interface MarcacaoDoDiaLocal {
  id: string;
  data: string;
  refeicoesMarcadas: RefeicaoMarcada[];
  refeicoes: RefeicaoDoDiaMarcado[];
  /** Instante da última mudança no aparelho (ISO); decide o mais novo no servidor. */
  alteradoEm: string;
  situacao: SituacaoLocal;
  motivo: string | null;
}

export type DadosMarcacaoDoDia = Pick<MarcacaoDoDiaLocal, 'data' | 'refeicoesMarcadas' | 'refeicoes'>;

/** "Marcar alimentos da dieta" no aparelho (uma por aluno, sem id). Não tem FALHOU: o envio só repete. */
export interface PreferenciaDeMarcacaoLocal {
  ativa: boolean;
  alteradoEm: string;
  situacao: 'LOCAL' | 'ENVIADO';
}

export interface PacoteSalvo {
  pacote: PainelAluno;
  salvoEm: string;
}

/** Registros enviados há mais de 60 dias saem do aparelho (o servidor também não aceita mais tão antigos). */
export const DIAS_GUARDADOS = 60;

/**
 * Prazo da fila retida quando o servidor recusa a sessão: se o mesmo usuário não entrar de novo em 30 dias, ela é
 * apagada. É tempo de sobra para reabrir o app (entrar é um toque) e curto para um aparelho guardar registros de quem
 * já não tem sessão; também fica dentro dos 60 dias em que o servidor ainda aceita registro.
 */
export const DIAS_FILA_RETIDA = 30;

/** `retida` = ainda dentro do prazo; `vencida` = passou do prazo e foi apagada; `nenhuma` = não havia fila retida. */
export type SituacaoDaFilaRetida = 'nenhuma' | 'retida' | 'vencida';

/** Marca gravada junto com a fila retida (documento `filaRetida`): quando a sessão foi recusada. */
export interface MarcaDaFilaRetida {
  desde: string;
}

export function filaRetidaVenceu(desde: string, agora: Date): boolean {
  return agora.getTime() >= Date.parse(desde) + DIAS_FILA_RETIDA * 86_400_000;
}

export interface ResultadoEnvio {
  id: string;
  situacao: 'ACEITO' | 'IGNORADO_ANTIGO' | 'RECUSADO';
  motivo: string | null;
}

/** Semana atual de execuções do servidor (segunda a domingo), para abrir sem internet. */
export interface HistoricoSemanaSalvo { inicio: string; dias: DiaDeTreino[] }

export interface RepositorioLocal {
  lerAtualizacao(): Promise<Atualizacao | null>;
  salvarAtualizacao(atualizacao: Atualizacao): Promise<void>;
  /** Rascunho da atualização, pela chave de {@link chaveDoRascunhoDaAtualizacao} (o id da ocorrência). */
  lerRascunhoAtualizacao(chave: string): Promise<RascunhoAtualizacao | null>;
  salvarRascunhoAtualizacao(chave: string, rascunho: RascunhoAtualizacao): Promise<void>;
  apagarRascunhoAtualizacao(chave: string): Promise<void>;
  /** Última anamnese vista online (a pendente ou a última enviada): o aluno continua respondendo sem internet. Nulo = nenhuma. */
  lerAnamnese(): Promise<AnamneseDetalhe | null>;
  salvarAnamnese(anamnese: AnamneseDetalhe | null): Promise<void>;
  /** Rascunho da anamnese, por anamnese (mesmo formato do da atualização: versão, respostas e fotos no aparelho). */
  lerRascunhoAnamnese(anamneseId: string): Promise<RascunhoAtualizacao | null>;
  salvarRascunhoAnamnese(anamneseId: string, rascunho: RascunhoAtualizacao): Promise<void>;
  apagarRascunhoAnamnese(anamneseId: string): Promise<void>;
  lerHistoricoSemana(): Promise<HistoricoSemanaSalvo | null>;
  salvarHistoricoSemana(historico: HistoricoSemanaSalvo): Promise<void>;
  readonly usuarioId: string;
  lerPacote(): Promise<PacoteSalvo | null>;
  /** Pacote num formato que este app não lê não entra: o guardado fica e `lerPacoteRecusado` passa a dizer que sim. */
  salvarPacote(pacote: PainelAluno): Promise<void>;
  /**
   * O último pacote que chegou (ou o guardado, lido por um app que já não o entende) tem um formato que este app não lê: o
   * treinador usou algo mais novo que o app instalado. Fica gravado para a tela explicar mesmo depois de reabrir sem
   * internet; um pacote legível salvo limpa a marca. Não toca na fila de envio nem nos registros.
   */
  lerPacoteRecusado(): Promise<boolean>;
  lerDieta(): Promise<DietaDoAluno | null>;
  salvarDieta(dieta: DietaDoAluno | null): Promise<void>;
  /**
   * Lista de compras do aluno (comprados, ajustes e itens dele), só deste aparelho; sai com a dieta no "Sair" e na
   * sessão recusada. Devolve o que estiver guardado, sem conferir: quem lê passa por `normalizarListaSalva`.
   */
  lerListaDeCompras(): Promise<unknown>;
  salvarListaDeCompras(lista: ListaDeComprasSalva | null): Promise<void>;
  /** Última mobilidade publicada vista online (só leitura); nulo = o aluno não tem. */
  lerMobilidade(): Promise<MobilidadeDoAluno | null>;
  salvarMobilidade(mobilidade: MobilidadeDoAluno | null): Promise<void>;
  /**
   * Última lista de demonstrações (fotos do catálogo e se há imagem própria) dos exercícios dos planos, vista online.
   * Só os caminhos e a data: a imagem própria nunca fica no aparelho (só pela API, com token).
   */
  lerDemonstracoes(): Promise<DemonstracaoDoAluno[]>;
  salvarDemonstracoes(demonstracoes: DemonstracaoDoAluno[]): Promise<void>;
  /** Por `exercicioUid|data`. */
  lerCargasDeTrabalho(): Promise<Record<string, number>>;
  salvarCargaDeTrabalho(exercicioUid: string, data: string, carga: number | null): Promise<Record<string, number>>;
  /**
   * O digitado das séries ainda sem registro (`dominio/rascunhoDaSerie`). Documento próprio, fora da fila de envio. Só saem
   * na leitura os de treino com mais de 60 dias. `registrar` apaga o da série.
   */
  lerRascunhosDeSerie(): Promise<RascunhosDeSerie>;
  /** Junta a mudança ao rascunho da série (`chaveDoRascunhoDaSerie`); `null` ou tudo vazio apaga. `em` = instante da digitação. Devolve todos. */
  salvarRascunhoDeSerie(chave: string, mudanca: MudancaDoRascunho | null, em: string): Promise<RascunhosDeSerie>;
  /** Na ordem em que foram criados. */
  listar(): Promise<RegistroLocal[]>;
  /**
   * Grava a série no aparelho na hora. Mesma série no mesmo dia (mesma versão) mantém o mesmo id e só atualiza os
   * valores: reenviar não duplica no servidor.
   */
  registrar(dados: DadosRegistro): Promise<RegistroLocal>;
  /**
   * O digitado vira registro sozinho (28/12): só grava se o rascunho `chave` ainda for o de `em`, na mesma operação que o
   * apaga. Assim a troca de série, o app indo para o fundo, o ✓ e o "Desfazer" não gravam duas vezes. O registro leva o
   * instante da DIGITAÇÃO: se outro aparelho gravou a série depois, o servidor fica com a dele. `null` = não era mais o mesmo.
   */
  registrarPreenchida(dados: DadosRegistro, rascunho: { chave: string; em: string }): Promise<RegistroLocal | null>;
  /**
   * O "Desfazer" de uma marcação: desmarca só se o registro ainda é o que ela gravou (`id` e `alteradoEm`) e a série não tem
   * rascunho, conferindo na mesma operação que grava; senão, devolve nulo e não mexe em nada.
   */
  desfazerMarcacao(gravado: Pick<RegistroLocal, 'id' | 'alteradoEm'>): Promise<RegistroLocal | null>;
  /** Até `limite` pendentes (LOCAL), os mais antigos primeiro. */
  pendentes(limite?: number): Promise<RegistroLocal[]>;
  /**
   * Aplica a resposta do servidor. Se o registro mudou no aparelho depois de enviado (`alteradoEm` diferente),
   * continua LOCAL para ir de novo com o valor novo. Enviados há mais de 60 dias saem do aparelho.
   */
  aplicarResultados(enviados: Pick<RegistroLocal, 'id' | 'alteradoEm'>[], resultados: ResultadoEnvio[]): Promise<void>;
  /** Mobilidade marcada, na ordem em que foi criada. */
  listarMobilidade(): Promise<RegistroMobilidadeLocal[]>;
  /**
   * Grava o item no aparelho na hora. O mesmo item no mesmo dia (mesma versão) mantém o mesmo id e só troca `feito`:
   * marcar, desmarcar e reenviar não duplicam no servidor.
   */
  registrarMobilidade(dados: DadosMobilidade): Promise<RegistroMobilidadeLocal>;
  /** Até `limite` pendentes (LOCAL) da mobilidade, os mais antigos primeiro. */
  pendentesMobilidade(limite?: number): Promise<RegistroMobilidadeLocal[]>;
  /** Como `aplicarResultados`, para a mobilidade. */
  aplicarResultadosMobilidade(
    enviados: Pick<RegistroMobilidadeLocal, 'id' | 'alteradoEm'>[],
    resultados: ResultadoEnvio[],
  ): Promise<void>;
  /** O servidor recusou a mobilidade inteira (fora do plano): os pendentes viram FALHOU com o motivo, para não repetir em laço. */
  recusarPendentesDaMobilidade(motivo: string): Promise<void>;
  /** Água marcada, na ordem em que foi criada. */
  /** "Senti dor" (cuidados): sai na mesma sincronização, com a chave que impede o reenvio de duplicar. */
  registrarDor(dor: DorRelatada): Promise<void>;
  /** Os relatos ainda não aceitos pelo servidor, do mais antigo para o mais novo. */
  pendentesDor(): Promise<DorRelatada[]>;
  removerDor(pedidoId: string): Promise<void>;
  listarAgua(): Promise<RegistroAguaLocal[]>;
  /** Grava a água do dia no aparelho na hora. O mesmo dia mantém o mesmo id e só troca os mililitros. */
  registrarAgua(dados: DadosAgua): Promise<RegistroAguaLocal>;
  /** Até `limite` pendentes (LOCAL) da água, os mais antigos primeiro. */
  pendentesAgua(limite?: number): Promise<RegistroAguaLocal[]>;
  /** Como `aplicarResultados`, para a água. */
  aplicarResultadosAgua(enviados: Pick<RegistroAguaLocal, 'id' | 'alteradoEm'>[], resultados: ResultadoEnvio[]): Promise<void>;
  /** Dias de marcação da dieta, na ordem em que foram criados. */
  listarMarcacoesDaDieta(): Promise<MarcacaoDoDiaLocal[]>;
  /** Grava o dia no aparelho na hora. O mesmo dia mantém o mesmo id e só troca os marcados. */
  registrarMarcacaoDoDia(dados: DadosMarcacaoDoDia): Promise<MarcacaoDoDiaLocal>;
  /** Até `limite` dias pendentes (LOCAL), os mais antigos primeiro. */
  pendentesMarcacoesDaDieta(limite?: number): Promise<MarcacaoDoDiaLocal[]>;
  /** Como `aplicarResultados`, para a marcação da dieta. */
  aplicarResultadosMarcacoesDaDieta(enviados: Pick<MarcacaoDoDiaLocal, 'id' | 'alteradoEm'>[], resultados: ResultadoEnvio[]): Promise<void>;
  /** O servidor recusou a rota inteira (403): os pendentes viram FALHOU com o motivo, para não repetir em laço. */
  recusarPendentesDasMarcacoes(motivo: string): Promise<void>;
  /** A preferência no aparelho; `null` = nunca mexeu (vale ligada). */
  lerPreferenciaDeMarcacao(): Promise<PreferenciaDeMarcacaoLocal | null>;
  /** Grava a preferência na hora, como LOCAL (a fila a envia quando houver internet). */
  gravarPreferenciaDeMarcacao(ativa: boolean): Promise<PreferenciaDeMarcacaoLocal>;
  /** O servidor aceitou: vira ENVIADO, a menos que o aluno tenha mudado de novo durante o envio (`alteradoEm` diferente). */
  marcarPreferenciaDeMarcacaoEnviada(alteradoEm: string): Promise<void>;
  /** Recipientes e meta da água no aparelho; `null` = nunca veio do servidor nem foi mexida (vale o padrão de fábrica). */
  lerPreferenciaDeAgua(): Promise<PreferenciaDeAguaLocal | null>;
  /** Grava a escolha do aluno na hora, como LOCAL (a fila a envia quando houver internet). */
  gravarPreferenciaDeAgua(preferencia: PreferenciaDeAgua): Promise<PreferenciaDeAguaLocal>;
  /** Guarda a do servidor (para o próximo uso sem internet), a menos que haja uma LOCAL ainda não enviada. */
  guardarPreferenciaDeAguaDoServidor(preferencia: PreferenciaDeAgua): Promise<void>;
  /** O servidor aceitou: vira ENVIADO, a menos que o aluno tenha mudado de novo durante o envio. */
  marcarPreferenciaDeAguaEnviada(alteradoEm: string): Promise<void>;
  /** Cardios gravados neste aparelho, na ordem em que foram criados (inclui os `removido`). */
  listarCardios(): Promise<RegistroCardioLocal[]>;
  /** Cria, corrige ou remove na hora; o mesmo registro mantém o `id` (reenviar não duplica). */
  registrarCardio(dados: DadosCardio): Promise<RegistroCardioLocal>;
  /** Até `limite` pendentes (LOCAL) dos cardios, os mais antigos primeiro. */
  pendentesCardios(limite?: number): Promise<RegistroCardioLocal[]>;
  /** Como `aplicarResultados`, para o cardio. */
  aplicarResultadosCardios(enviados: Pick<RegistroCardioLocal, 'id' | 'alteradoEm'>[], resultados: ResultadoEnvio[]): Promise<void>;
  /** O servidor recusou a rota inteira (403): os pendentes viram FALHOU com o motivo, para não repetir em laço. */
  recusarPendentesDosCardios(motivo: string): Promise<void>;
  lerCardioEmAndamento(): Promise<CardioEmAndamento | null>;
  /** `null` = finalizado ou descartado. */
  salvarCardioEmAndamento(emAndamento: CardioEmAndamento | null): Promise<void>;
  /** Treinos concluídos (ou reabertos), na ordem em que foram criados. */
  listarSessoesConcluidas(): Promise<RegistroSessaoConcluidaLocal[]>;
  /**
   * Grava a conclusão no aparelho na hora. O mesmo treino (versão, sessão e dia) mantém o mesmo id e só troca os valores:
   * concluir, reabrir e reenviar não duplicam no servidor.
   */
  registrarSessaoConcluida(dados: DadosSessaoConcluida): Promise<RegistroSessaoConcluidaLocal>;
  /** Até `limite` pendentes (LOCAL) das conclusões, os mais antigos primeiro. */
  pendentesSessoesConcluidas(limite?: number): Promise<RegistroSessaoConcluidaLocal[]>;
  /** Como `aplicarResultados`, para as conclusões. */
  aplicarResultadosSessoesConcluidas(
    enviados: Pick<RegistroSessaoConcluidaLocal, 'id' | 'alteradoEm'>[],
    resultados: ResultadoEnvio[],
  ): Promise<void>;
  /**
   * Tira da fila, sem enviar, as conclusões ainda LOCAL com data anterior a `limite` (o primeiro dia que o servidor
   * aceita, `inicioDaJanelaDeConclusao`): ficaram presas com a chave "Concluir treino" desligada por mais de 60 dias e o
   * servidor as recusaria para sempre. ENVIADO e FALHOU não mudam. Devolve quantas saíram.
   */
  descartarSessoesConcluidasAntesDe(limite: string): Promise<number>;
  /** Notas dos exercícios, na ordem em que foram criadas (inclui as apagadas ainda não enviadas, `texto` nulo). */
  listarNotas(): Promise<RegistroNotaLocal[]>;
  /**
   * Grava a nota no aparelho na hora. A mesma nota (versão, exercício e dia) mantém o id e só troca o texto; `texto` nulo
   * apaga. Apagar o que nunca existiu não grava nada e devolve `null`.
   */
  registrarNota(dados: DadosNota): Promise<RegistroNotaLocal | null>;
  pendentesNotas(limite?: number): Promise<RegistroNotaLocal[]>;
  aplicarResultadosNotas(enviados: Pick<RegistroNotaLocal, 'id' | 'alteradoEm'>[], resultados: ResultadoEnvio[]): Promise<void>;
  /**
   * "Descartar treino": apaga o texto das notas daquele treino (versão, sessão e dia) e as deixa na fila para apagar no
   * servidor também. Devolve quantas tinham texto.
   */
  apagarNotasDoTreino(treino: { planoVersaoId: string; sessaoUid: string; data: string }): Promise<number>;
  /** Cache de `GET /aluno/notas-de-exercicio/ultimas` (a última nota de cada exercício da biblioteca) para o "Última vez" offline. */
  lerUltimasNotas(): Promise<UltimaNota[]>;
  salvarUltimasNotas(ultimas: UltimaNota[]): Promise<void>;
  /**
   * Escolha kg ⇄ placas e peso da placa por exercício (`placasDoAluno.ts`): o último estado e as mudanças ainda não enviadas.
   * Documento próprio; ao sair só as mudanças ainda não enviadas ficam (fila retida). Quem lê passa por `lerPlacasSalvas`.
   */
  lerPlacas(): Promise<unknown>;
  salvarPlacas(placas: PlacasSalvas): Promise<void>;

  // ---- Aparelhos do aluno (memória sincronizada; `situacao` LOCAL = na fila) ----
  lerAparelhos(): Promise<AparelhoLocal[]>;
  /** Lê, muda e grava numa operação só (o envio não atropela a edição feita enquanto está no ar). Devolve o gravado. */
  alterarAparelhos(mudar: (atuais: AparelhoLocal[]) => AparelhoLocal[]): Promise<AparelhoLocal[]>;
  /** Fila de mídia (D6): fotos e vídeo do treino, enviados só depois de o servidor aceitar a sessão concluída. */
  listarMidias(): Promise<MidiaPendente[]>;
  adicionarMidia(dados: DadosMidia): Promise<MidiaPendente>;
  /**
   * Até `limite` itens `aguardando` com a espera vencida (`agoraIso`) cuja sessão concluída o servidor já aceitou
   * (`ENVIADO`), os mais antigos primeiro.
   */
  midiasParaEnviar(agoraIso: string, limite?: number): Promise<MidiaPendente[]>;
  atualizarMidia(id: string, mudanca: MudancaDaMidia): Promise<void>;
  /** O app foi fechado no meio do envio: o que ficou `enviando` volta a `aguardando`. Devolve quantos. */
  recolocarMidiasEnviando(): Promise<number>;
  /** "Reenviar": o item `falhou` volta a `aguardando` com as tentativas zeradas. `false` se não está em `falhou`. */
  reenviarMidia(id: string): Promise<boolean>;
  /** Tira o item da fila e o devolve (quem chama apaga o arquivo local); `null` se não existe. */
  removerMidia(id: string): Promise<MidiaPendente | null>;
  /** Tira da fila todas as mídias da sessão concluída e as devolve. */
  removerMidiasDaSessao(sessaoConcluidaId: string): Promise<MidiaPendente[]>;
  /** Esquece o início do treino (`chaveDoInicioDoTreino`): o "Descartar treino" recomeça do zero. */
  apagarInicioDoTreino(chave: string): Promise<void>;
  /**
   * Instante da primeira série marcada como feita de cada treino (versão|sessão|dia, ver `chaveDoInicioDoTreino`). Só
   * no aparelho: nunca vai ao servidor nem à fila retida.
   */
  lerIniciosDoTreino(): Promise<Record<string, string>>;
  /** Grava o início uma única vez (insere se ausente, nunca sobrescreve). Devolve o instante que vale. */
  marcarInicioDoTreino(chave: string, instanteIso: string): Promise<string>;
  inicioDoTreino(chave: string): Promise<string | null>;
  /** "Tentar de novo": os que falharam (séries, mobilidade, conclusões, água e notas) voltam para a fila de envio. Devolve quantos. A mídia tem o próprio `reenviarMidia`. */
  reenviarFalhas(): Promise<number>;
  /**
   * Devolve à fila, sozinho (D6 revista em 29/12), o que o servidor tinha recusado por pasta concluída (séries, mobilidade e
   * cardio) e a conclusão de treino que falhou porque as séries dela tinham sido recusadas. Acha pelo motivo gravado: uma
   * recusa por outro motivo não volta mais. Devolve quantos voltaram.
   */
  reenviarRecusadosDaPastaConcluida(conclusoesDesde: string): Promise<number>; // conclusão mais velha fica como falha: na fila seria apagada sem aviso
  /** Ao sair da conta: apaga tudo deste usuário no aparelho. Depois disso o repositório não grava mais nada. */
  apagarTudo(): Promise<void>;
  /**
   * Servidor recusou a sessão: apaga tudo que é dado da pessoa (plano, dieta, mobilidade, rascunhos, cargas, registros
   * já enviados ou recusados) e guarda **só** os registros ainda não enviados (LOCAL), com a data da recusa. Devolve
   * quantos ficaram; sem nenhum, apaga tudo como `apagarTudo`. Depois disso o repositório não grava mais nada.
   */
  reterSoAFila(): Promise<number>;
  /**
   * Se há fila retida e passou de `DIAS_FILA_RETIDA`, apaga tudo deste usuário (o repositório continua usável).
   * Devolve o que havia: `retida` (dentro do prazo, intacta), `vencida` (apagada) ou `nenhuma`.
   */
  descartarFilaRetidaVencida(): Promise<SituacaoDaFilaRetida>;
  /** O mesmo usuário entrou de novo: tira a marca e a fila volta a ser a fila normal de envio. `true` se havia marca. */
  retomarFilaRetida(): Promise<boolean>;
  /** Libera recursos (conexão do banco). Pode voltar a ser usado depois: reabre sozinho. */
  fechar(): Promise<void>;
}

/** Instante da nova mudança: o relógio, mas sempre depois da mudança anterior (mesmo milissegundo ainda fica em ordem). */
export function proximoInstante(agora: Date, anterior: string | null | undefined): string {
  let instante = agora.getTime();
  if (anterior && instante <= Date.parse(anterior)) instante = Date.parse(anterior) + 1;
  return new Date(instante).toISOString();
}

/** O instante do registro salvo sozinho: o da digitação, nunca no futuro (relógio do aparelho atrasado depois de digitar). */
export function instanteDaDigitacao(em: string, agora: Date): Date {
  const digitado = Date.parse(em);
  return Number.isNaN(digitado) || digitado > agora.getTime() ? agora : new Date(digitado);
}

/** Data (AAAA-MM-DD) a partir da qual registros já enviados ainda ficam no aparelho. */
export function limiteGuardados(agora: Date): string {
  return new Date(agora.getTime() - DIAS_GUARDADOS * 86_400_000).toISOString().slice(0, 10);
}

/** Chave natural do servidor para a conclusão. */
export const chaveDaSessaoConcluida = (r: Pick<RegistroSessaoConcluidaLocal, 'planoVersaoId' | 'sessaoUid' | 'data'>) =>
  `${r.planoVersaoId}|${r.sessaoUid}|${r.data}`;

/** Chave do início do treino: a mesma versão + sessão + dia da conclusão. */
export const chaveDoInicioDoTreino = (planoVersaoId: string, sessaoUid: string, data: string) =>
  `${planoVersaoId}|${sessaoUid}|${data}`;

/** Data (último pedaço) de uma chave de início do treino. */
const dataDaChaveDeInicio = (chave: string) => chave.slice(chave.lastIndexOf('|') + 1);

const chaveDoRegistro = (r: Pick<RegistroLocal, 'planoVersaoId' | 'serieUid' | 'data'>) =>
  `${r.planoVersaoId}|${r.serieUid}|${r.data}`;

/** Chave natural do servidor para a mobilidade (a seção não entra: o item é único na versão). */
export const chaveDaMobilidade = (r: Pick<RegistroMobilidadeLocal, 'planoVersaoId' | 'itemUid' | 'data'>) =>
  `${r.planoVersaoId}|${r.itemUid}|${r.data}`;

/**
 * Chave do rascunho da atualização: o id da ocorrência (várias por pasta). Sem id (cópia salva antes da V153), a pasta, como
 * antes.
 */
export const chaveDoRascunhoDaAtualizacao = (a: Pick<Atualizacao, 'id' | 'pastaId'>) => a.id ?? a.pastaId;

/**
 * Lê o rascunho da ocorrência. shortcut: transição do app sem OTA (D15): o app antigo guardava o rascunho na chave da pasta, e o
 * que ele respondia era a atualização do painel, a principal (a mesma para onde a API leva o corpo antigo). Sem rascunho no id,
 * o da pasta vai para a principal (a cópia salva por `salvarAtualizacao`) e a chave antiga sai; as outras ocorrências não o
 * herdam. Sai no passo 5 de docs/planos/atualizacoes-recorrentes-11-12.md.
 */
export async function lerRascunhoDaOcorrencia(repo: Pick<RepositorioLocal, 'lerAtualizacao' | 'lerRascunhoAtualizacao' | 'salvarRascunhoAtualizacao' | 'apagarRascunhoAtualizacao'>,
  a: Pick<Atualizacao, 'id' | 'pastaId'>): Promise<RascunhoAtualizacao | null> {
  const chave = chaveDoRascunhoDaAtualizacao(a);
  if (!chave) return null;
  const doId = await repo.lerRascunhoAtualizacao(chave);
  if (doId || !a.id || !a.pastaId || (await repo.lerAtualizacao())?.id !== a.id) return doId;
  const daPasta = await repo.lerRascunhoAtualizacao(a.pastaId);
  if (!daPasta) return null;
  await repo.salvarRascunhoAtualizacao(a.id, daPasta);
  await repo.apagarRascunhoAtualizacao(a.pastaId);
  return daPasta;
}

export class RepositorioChaveValor implements RepositorioLocal {
  lerAtualizacao(): Promise<Atualizacao | null> { return this.emFila(() => this.lerJson('atualizacao', null)); }
  salvarAtualizacao(atualizacao: Atualizacao): Promise<void> { return this.emFila(() => this.gravarJson('atualizacao', atualizacao)); }
  lerRascunhoAtualizacao(chave: string): Promise<RascunhoAtualizacao | null> {
    return this.emFila(() => this.lerJson(`atualizacao:rascunho:${chave}`,null));
  }
  salvarRascunhoAtualizacao(chave: string, rascunho: RascunhoAtualizacao): Promise<void> {
    return this.emFila(() => this.gravarJson(`atualizacao:rascunho:${chave}`,rascunho));
  }
  apagarRascunhoAtualizacao(chave: string): Promise<void> {
    return this.emFila(async () => { if (!this.encerrado) await this.kv.apagar([this.chave(`atualizacao:rascunho:${chave}`)]); });
  }
  lerAnamnese(): Promise<AnamneseDetalhe | null> { return this.emFila(() => this.lerJson<AnamneseDetalhe | null>('anamnese', null)); }
  salvarAnamnese(anamnese: AnamneseDetalhe | null): Promise<void> { return this.emFila(() => this.gravarJson('anamnese', anamnese)); }
  lerRascunhoAnamnese(anamneseId: string): Promise<RascunhoAtualizacao | null> {
    return this.emFila(() => this.lerJson(`anamnese:rascunho:${anamneseId}`, null));
  }
  salvarRascunhoAnamnese(anamneseId: string, rascunho: RascunhoAtualizacao): Promise<void> {
    return this.emFila(() => this.gravarJson(`anamnese:rascunho:${anamneseId}`, rascunho));
  }
  apagarRascunhoAnamnese(anamneseId: string): Promise<void> {
    return this.emFila(async () => { if (!this.encerrado) await this.kv.apagar([this.chave(`anamnese:rascunho:${anamneseId}`)]); });
  }
  private fila: Promise<unknown> = Promise.resolve();
  private encerrado = false;

  constructor(
    private readonly kv: ChaveValor,
    readonly usuarioId: string,
    private readonly novoId: () => string,
    private readonly agora: () => Date = () => new Date(),
  ) {}

  private chave(nome: string) {
    return `${prefixoDoUsuario(this.usuarioId)}${nome}`;
  }

  /**
   * Uma operação por vez: ler-alterar-gravar sem pisar em outra (registro durante a sincronização). Depois de
   * `apagarTudo` (sair da conta) não grava mais: `lerJson` devolve vazio e `gravarJson` ignora.
   */
  private emFila<T>(op: () => Promise<T>): Promise<T> {
    const resultado = this.fila.then(op, op);
    this.fila = resultado.catch(() => undefined);
    // Gravação em curso segura a troca automática da web.
    return ocupadoAte('gravando', resultado);
  }

  private async lerJson<T>(nome: string, padrao: T): Promise<T> {
    if (this.encerrado) return padrao;
    const texto = await this.kv.ler(this.chave(nome));
    if (!texto) return padrao;
    try {
      return JSON.parse(texto) as T;
    } catch {
      return padrao;
    }
  }

  private async gravarJson(nome: string, valor: unknown) {
    if (this.encerrado) return;
    await this.kv.gravar(this.chave(nome), JSON.stringify(valor));
  }

  // ---- Pacote (plano publicado, marca, últimas cargas) ----

  lerPacote(): Promise<PacoteSalvo | null> {
    return this.emFila(async () => {
      const salvo = await this.lerJson<unknown>('pacote', null);
      if (pacoteNoFormatoAtual(salvo)) return salvo;
      await this.kv.apagar([this.chave('pacote')]);
      // Só havendo algo recusado (nada salvo não é recusa) e o repositório ainda aberto (depois do "Sair" não grava).
      if (salvo !== null && !this.encerrado) await this.gravarJson('pacoteRecusado', true);
      return null;
    });
  }

  salvarPacote(pacote: PainelAluno): Promise<void> {
    return this.emFila(async () => {
      if (this.encerrado) return;
      const salvo = { pacote, salvoEm: this.agora().toISOString() };
      // Formato que este app não lê (o treinador usou algo mais novo): o plano guardado fica, só a marca entra.
      if (!pacoteNoFormatoAtual(salvo)) return this.gravarJson('pacoteRecusado', true);
      await this.kv.apagar([this.chave('pacoteRecusado')]);
      await this.gravarJson('pacote', salvo);
    });
  }

  lerPacoteRecusado(): Promise<boolean> {
    return this.emFila(async () => (await this.lerJson<boolean>('pacoteRecusado', false)) === true);
  }

  // ---- Dieta (só leitura, cache da última vista online) ----

  lerDieta(): Promise<DietaDoAluno | null> {
    return this.emFila(() => this.lerJson<DietaDoAluno | null>('dieta', null));
  }

  salvarDieta(dieta: DietaDoAluno | null): Promise<void> {
    return this.emFila(() => this.gravarJson('dieta', dieta));
  }

  lerListaDeCompras(): Promise<unknown> {
    return this.emFila(() => this.lerJson<unknown>('listaDeCompras', null));
  }

  salvarListaDeCompras(lista: ListaDeComprasSalva | null): Promise<void> {
    return this.emFila(() => this.gravarJson('listaDeCompras', lista));
  }

  lerMobilidade(): Promise<MobilidadeDoAluno | null> {
    return this.emFila(() => this.lerJson<MobilidadeDoAluno | null>('mobilidade', null));
  }

  salvarMobilidade(mobilidade: MobilidadeDoAluno | null): Promise<void> {
    return this.emFila(() => this.gravarJson('mobilidade', mobilidade));
  }

  lerDemonstracoes(): Promise<DemonstracaoDoAluno[]> {
    return this.emFila(() => this.lerJson<DemonstracaoDoAluno[]>('demonstracoes', []));
  }

  salvarDemonstracoes(demonstracoes: DemonstracaoDoAluno[]): Promise<void> {
    return this.emFila(() => this.gravarJson('demonstracoes', demonstracoes));
  }

  lerHistoricoSemana(): Promise<HistoricoSemanaSalvo | null> {
    return this.emFila(() => this.lerJson<HistoricoSemanaSalvo | null>('historicoSemana', null));
  }
  salvarHistoricoSemana(historico: HistoricoSemanaSalvo): Promise<void> {
    return this.emFila(() => this.gravarJson('historicoSemana', historico));
  }

  // ---- Carga de trabalho do dia, por exercício do plano ----

  lerCargasDeTrabalho(): Promise<Record<string, number>> {
    return this.emFila(() => this.lerJson<Record<string, number>>('cargas', {}));
  }

  salvarCargaDeTrabalho(exercicioUid: string, data: string, carga: number | null): Promise<Record<string, number>> {
    return this.emFila(async () => {
      const cargas = await this.lerJson<Record<string, number>>('cargas', {});
      const chave = `${exercicioUid}|${data}`;
      if (carga === null) delete cargas[chave];
      else cargas[chave] = carga;
      await this.gravarJson('cargas', cargas);
      return cargas;
    });
  }

  // ---- Rascunho das séries (antes do ✓) ----

  lerRascunhosDeSerie(): Promise<RascunhosDeSerie> {
    return this.emFila(async () => {
      const lidos = await this.lerJson<unknown>('rascunhosDeSerie', {});
      const podados = podarRascunhos(lidos, limiteGuardados(this.agora()));
      if (lidos && typeof lidos === 'object' && Object.keys(lidos).length !== Object.keys(podados).length) await this.gravarJson('rascunhosDeSerie', podados);
      return podados;
    });
  }

  salvarRascunhoDeSerie(chave: string, mudanca: MudancaDoRascunho | null, em: string): Promise<RascunhosDeSerie> {
    return this.emFila(async () => {
      const novos = aplicarRascunho(podarRascunhos(await this.lerJson<unknown>('rascunhosDeSerie', {}), limiteGuardados(this.agora())), chave, mudanca, em);
      await this.gravarJson('rascunhosDeSerie', novos);
      return novos;
    });
  }

  // ---- Registros ----

  listar(): Promise<RegistroLocal[]> {
    return this.emFila(() => this.lerJson<RegistroLocal[]>('registros', []));
  }

  registrar(dados: DadosRegistro): Promise<RegistroLocal> {
    return this.emFila(() => this.gravarRegistro(dados, this.agora()));
  }

  registrarPreenchida(dados: DadosRegistro, rascunho: { chave: string; em: string }): Promise<RegistroLocal | null> {
    return this.emFila(async () => {
      if (this.encerrado) return null;
      const atual = podarRascunhos(await this.lerJson<unknown>('rascunhosDeSerie', {}), '')[rascunho.chave];
      return atual?.em === rascunho.em ? this.gravarRegistro(dados, instanteDaDigitacao(rascunho.em, this.agora())) : null;
    });
  }

  desfazerMarcacao(gravado: Pick<RegistroLocal, 'id' | 'alteradoEm'>): Promise<RegistroLocal | null> {
    return this.emFila(async () => {
      const atual = (await this.lerJson<RegistroLocal[]>('registros', [])).find((r) => r.id === gravado.id);
      if (atual?.alteradoEm !== gravado.alteradoEm) return null;
      const rascunhos = podarRascunhos(await this.lerJson<unknown>('rascunhosDeSerie', {}), '');
      return semRascunhosDaSerie(rascunhos, atual) === rascunhos ? this.gravarRegistro({ ...atual, concluida: false }, this.agora()) : null;
    });
  }

  /** Dentro da fila: o registro da série no dia (mesmo id) e a saída do rascunho dela. */
  private async gravarRegistro(dados: DadosRegistro, instante: Date): Promise<RegistroLocal> {
    const lista = await this.lerJson<RegistroLocal[]>('registros', []);
    const chave = chaveDoRegistro(dados);
    const i = lista.findIndex((r) => chaveDoRegistro(r) === chave);
    const anterior = i >= 0 ? lista[i] : null;
    const registro: RegistroLocal = {
      ...registroComPlacas(dados),
      id: anterior?.id ?? this.novoId(),
      alteradoEm: proximoInstante(instante, anterior?.alteradoEm),
      situacao: 'LOCAL',
      motivo: null,
    };
    if (i >= 0) lista[i] = registro;
    else lista.push(registro);
    await this.gravarJson('registros', lista);
    // O registro manda nos campos da série daqui em diante: o rascunho dela sai (mesma fila, sem outra gravação se não há).
    const rascunhos = (await this.lerJson<Record<string, unknown> | null>('rascunhosDeSerie', {})) ?? {};
    const semOsDela = semRascunhosDaSerie(rascunhos, dados);
    if (semOsDela !== rascunhos) await this.gravarJson('rascunhosDeSerie', semOsDela);
    return registro;
  }

  pendentes(limite = 300): Promise<RegistroLocal[]> {
    return this.emFila(async () => {
      const lista = await this.lerJson<RegistroLocal[]>('registros', []);
      return lista
        .filter((r) => r.situacao === 'LOCAL')
        .sort((a, b) => a.alteradoEm.localeCompare(b.alteradoEm))
        .slice(0, limite);
    });
  }

  aplicarResultados(
    enviados: Pick<RegistroLocal, 'id' | 'alteradoEm'>[],
    resultados: ResultadoEnvio[],
  ): Promise<void> {
    return this.emFila(async () => {
      const lista = await this.lerJson<RegistroLocal[]>('registros', []);
      const enviadoEm = new Map(enviados.map((e) => [e.id, e.alteradoEm]));
      const porId = new Map(resultados.map((r) => [r.id, r]));
      for (const r of lista) {
        const resultado = porId.get(r.id);
        if (!resultado || r.situacao !== 'LOCAL' || enviadoEm.get(r.id) !== r.alteradoEm) continue;
        if (resultado.situacao === 'RECUSADO') {
          r.situacao = 'FALHOU';
          r.motivo = resultado.motivo ?? 'Recusado pelo servidor.';
        } else {
          r.situacao = 'ENVIADO';
          r.motivo = null;
        }
      }
      const limite = limiteGuardados(this.agora());
      await this.gravarJson(
        'registros',
        lista.filter((r) => r.situacao !== 'ENVIADO' || r.data >= limite),
      );
    });
  }

  // ---- Mobilidade (depósito próprio, mesma fila de envio) ----

  listarMobilidade(): Promise<RegistroMobilidadeLocal[]> {
    return this.emFila(() => this.lerJson<RegistroMobilidadeLocal[]>('registrosMobilidade', []));
  }

  registrarMobilidade(dados: DadosMobilidade): Promise<RegistroMobilidadeLocal> {
    return this.emFila(async () => {
      const lista = await this.lerJson<RegistroMobilidadeLocal[]>('registrosMobilidade', []);
      const chave = chaveDaMobilidade(dados);
      const i = lista.findIndex((r) => chaveDaMobilidade(r) === chave);
      const anterior = i >= 0 ? lista[i] : null;
      const registro: RegistroMobilidadeLocal = {
        ...dados,
        id: anterior?.id ?? this.novoId(),
        alteradoEm: proximoInstante(this.agora(), anterior?.alteradoEm),
        situacao: 'LOCAL',
        motivo: null,
      };
      if (i >= 0) lista[i] = registro;
      else lista.push(registro);
      await this.gravarJson('registrosMobilidade', lista);
      return registro;
    });
  }

  pendentesMobilidade(limite = 300): Promise<RegistroMobilidadeLocal[]> {
    return this.emFila(async () => {
      const lista = await this.lerJson<RegistroMobilidadeLocal[]>('registrosMobilidade', []);
      return lista
        .filter((r) => r.situacao === 'LOCAL')
        .sort((a, b) => a.alteradoEm.localeCompare(b.alteradoEm))
        .slice(0, limite);
    });
  }

  aplicarResultadosMobilidade(
    enviados: Pick<RegistroMobilidadeLocal, 'id' | 'alteradoEm'>[],
    resultados: ResultadoEnvio[],
  ): Promise<void> {
    return this.emFila(async () => {
      const lista = await this.lerJson<RegistroMobilidadeLocal[]>('registrosMobilidade', []);
      const enviadoEm = new Map(enviados.map((e) => [e.id, e.alteradoEm]));
      const porId = new Map(resultados.map((r) => [r.id, r]));
      for (const r of lista) {
        const resultado = porId.get(r.id);
        if (!resultado || r.situacao !== 'LOCAL' || enviadoEm.get(r.id) !== r.alteradoEm) continue;
        if (resultado.situacao === 'RECUSADO') {
          r.situacao = 'FALHOU';
          r.motivo = resultado.motivo ?? 'Recusado pelo servidor.';
        } else {
          r.situacao = 'ENVIADO';
          r.motivo = null;
        }
      }
      const limite = limiteGuardados(this.agora());
      await this.gravarJson(
        'registrosMobilidade',
        lista.filter((r) => r.situacao !== 'ENVIADO' || r.data >= limite),
      );
    });
  }

  recusarPendentesDaMobilidade(motivo: string): Promise<void> {
    return this.emFila(async () => {
      const lista = await this.lerJson<RegistroMobilidadeLocal[]>('registrosMobilidade', []);
      for (const r of lista) {
        if (r.situacao === 'LOCAL') {
          r.situacao = 'FALHOU';
          r.motivo = motivo;
        }
      }
      await this.gravarJson('registrosMobilidade', lista);
    });
  }

  // ---- Água do dia (depósito próprio, mesma fila de envio) ----

  listarAgua(): Promise<RegistroAguaLocal[]> {
    return this.emFila(async () => (await this.lerJson<RegistroAguaLocal[]>('registrosAgua', [])).map((r) => ({ ...r, registros: r.registros ?? null })));
  }

  registrarDor(dor: DorRelatada): Promise<void> {
    return this.emFila(async () => {
      const lista = await this.lerJson<DorRelatada[]>('doresRelatadas', []);
      await this.gravarJson('doresRelatadas', [...lista.filter((d) => d.pedidoId !== dor.pedidoId), dor]);
    });
  }

  pendentesDor(): Promise<DorRelatada[]> {
    return this.emFila(() => this.lerJson<DorRelatada[]>('doresRelatadas', []));
  }

  removerDor(pedidoId: string): Promise<void> {
    return this.emFila(async () => {
      const lista = await this.lerJson<DorRelatada[]>('doresRelatadas', []);
      await this.gravarJson('doresRelatadas', lista.filter((d) => d.pedidoId !== pedidoId));
    });
  }

  registrarAgua(dados: DadosAgua): Promise<RegistroAguaLocal> {
    return this.emFila(async () => {
      const lista = await this.lerJson<RegistroAguaLocal[]>('registrosAgua', []);
      const i = lista.findIndex((r) => r.data === dados.data);
      const anterior = i >= 0 ? lista[i] : null;
      const registro: RegistroAguaLocal = {
        data: dados.data,
        aguaMl: dados.aguaMl,
        registros: dados.registros ?? null,
        id: anterior?.id ?? this.novoId(),
        alteradoEm: proximoInstante(this.agora(), anterior?.alteradoEm),
        situacao: 'LOCAL',
        motivo: null,
      };
      if (i >= 0) lista[i] = registro;
      else lista.push(registro);
      await this.gravarJson('registrosAgua', lista);
      return registro;
    });
  }

  pendentesAgua(limite = 300): Promise<RegistroAguaLocal[]> {
    return this.emFila(async () => {
      const lista = await this.lerJson<RegistroAguaLocal[]>('registrosAgua', []);
      return lista
        .filter((r) => r.situacao === 'LOCAL')
        .sort((a, b) => a.alteradoEm.localeCompare(b.alteradoEm))
        .slice(0, limite)
        .map((r) => ({ ...r, registros: r.registros ?? null }));
    });
  }

  aplicarResultadosAgua(enviados: Pick<RegistroAguaLocal, 'id' | 'alteradoEm'>[], resultados: ResultadoEnvio[]): Promise<void> {
    return this.emFila(async () => {
      const lista = await this.lerJson<RegistroAguaLocal[]>('registrosAgua', []);
      const enviadoEm = new Map(enviados.map((e) => [e.id, e.alteradoEm]));
      const porId = new Map(resultados.map((r) => [r.id, r]));
      for (const r of lista) {
        const resultado = porId.get(r.id);
        if (!resultado || r.situacao !== 'LOCAL' || enviadoEm.get(r.id) !== r.alteradoEm) continue;
        if (resultado.situacao === 'RECUSADO') {
          r.situacao = 'FALHOU';
          r.motivo = resultado.motivo ?? 'Recusado pelo servidor.';
        } else {
          r.situacao = 'ENVIADO';
          r.motivo = null;
        }
      }
      const limite = limiteGuardados(this.agora());
      await this.gravarJson('registrosAgua', lista.filter((r) => r.situacao !== 'ENVIADO' || r.data >= limite));
    });
  }

  // ---- Marcação da dieta (depósito próprio, mesma fila de envio) ----

  listarMarcacoesDaDieta(): Promise<MarcacaoDoDiaLocal[]> {
    return this.emFila(async () => (await this.lerJson<MarcacaoDoDiaLocal[]>('marcacoesDaDieta', [])).filter(noFormatoAtual));
  }

  registrarMarcacaoDoDia(dados: DadosMarcacaoDoDia): Promise<MarcacaoDoDiaLocal> {
    return this.emFila(async () => {
      const lista = await this.lerJson<MarcacaoDoDiaLocal[]>('marcacoesDaDieta', []);
      const i = lista.findIndex((r) => r.data === dados.data);
      const anterior = i >= 0 ? lista[i] : null;
      const registro: MarcacaoDoDiaLocal = {
        data: dados.data,
        refeicoesMarcadas: dados.refeicoesMarcadas,
        refeicoes: dados.refeicoes,
        id: anterior?.id ?? this.novoId(),
        alteradoEm: proximoInstante(this.agora(), anterior?.alteradoEm),
        situacao: 'LOCAL',
        motivo: null,
      };
      if (i >= 0) lista[i] = registro;
      else lista.push(registro);
      await this.gravarJson('marcacoesDaDieta', lista);
      return registro;
    });
  }

  pendentesMarcacoesDaDieta(limite = 100): Promise<MarcacaoDoDiaLocal[]> {
    return this.emFila(async () => {
      const lista = await this.lerJson<MarcacaoDoDiaLocal[]>('marcacoesDaDieta', []);
      return lista
        .filter((r) => r.situacao === 'LOCAL')
        .sort((a, b) => a.alteradoEm.localeCompare(b.alteradoEm))
        .slice(0, limite);
    });
  }

  aplicarResultadosMarcacoesDaDieta(enviados: Pick<MarcacaoDoDiaLocal, 'id' | 'alteradoEm'>[], resultados: ResultadoEnvio[]): Promise<void> {
    return this.emFila(async () => {
      const lista = await this.lerJson<MarcacaoDoDiaLocal[]>('marcacoesDaDieta', []);
      const enviadoEm = new Map(enviados.map((e) => [e.id, e.alteradoEm]));
      const porId = new Map(resultados.map((r) => [r.id, r]));
      for (const r of lista) {
        const resultado = porId.get(r.id);
        if (!resultado || r.situacao !== 'LOCAL' || enviadoEm.get(r.id) !== r.alteradoEm) continue;
        if (resultado.situacao === 'RECUSADO') {
          r.situacao = 'FALHOU';
          r.motivo = resultado.motivo ?? 'Recusado pelo servidor.';
        } else {
          r.situacao = 'ENVIADO';
          r.motivo = null;
        }
      }
      const limite = limiteGuardados(this.agora());
      await this.gravarJson('marcacoesDaDieta', lista.filter((r) => r.situacao !== 'ENVIADO' || r.data >= limite));
    });
  }

  recusarPendentesDasMarcacoes(motivo: string): Promise<void> {
    return this.emFila(async () => {
      const lista = await this.lerJson<MarcacaoDoDiaLocal[]>('marcacoesDaDieta', []);
      for (const r of lista) {
        if (r.situacao === 'LOCAL') {
          r.situacao = 'FALHOU';
          r.motivo = motivo;
        }
      }
      await this.gravarJson('marcacoesDaDieta', lista);
    });
  }

  lerPreferenciaDeMarcacao(): Promise<PreferenciaDeMarcacaoLocal | null> {
    return this.emFila(() => this.lerJson<PreferenciaDeMarcacaoLocal | null>('preferenciaDeMarcacao', null));
  }

  gravarPreferenciaDeMarcacao(ativa: boolean): Promise<PreferenciaDeMarcacaoLocal> {
    return this.emFila(async () => {
      const anterior = await this.lerJson<PreferenciaDeMarcacaoLocal | null>('preferenciaDeMarcacao', null);
      const preferencia: PreferenciaDeMarcacaoLocal = { ativa, alteradoEm: proximoInstante(this.agora(), anterior?.alteradoEm), situacao: 'LOCAL' };
      await this.gravarJson('preferenciaDeMarcacao', preferencia);
      return preferencia;
    });
  }

  marcarPreferenciaDeMarcacaoEnviada(alteradoEm: string): Promise<void> {
    return this.emFila(async () => {
      const atual = await this.lerJson<PreferenciaDeMarcacaoLocal | null>('preferenciaDeMarcacao', null);
      if (atual && atual.situacao === 'LOCAL' && atual.alteradoEm === alteradoEm) {
        await this.gravarJson('preferenciaDeMarcacao', { ...atual, situacao: 'ENVIADO' });
      }
    });
  }

  lerPreferenciaDeAgua(): Promise<PreferenciaDeAguaLocal | null> {
    return this.emFila(() => this.lerJson<PreferenciaDeAguaLocal | null>('preferenciaDeAgua', null));
  }

  gravarPreferenciaDeAgua(p: PreferenciaDeAgua): Promise<PreferenciaDeAguaLocal> {
    return this.emFila(async () => {
      const anterior = await this.lerJson<PreferenciaDeAguaLocal | null>('preferenciaDeAgua', null);
      // A meta do treinador é só leitura: fica a que o servidor mandou, nunca a que a tela devolve.
      const preferencia: PreferenciaDeAguaLocal = { recipientes: p.recipientes, metaMl: p.metaMl, metaDoTreinadorMl: anterior?.metaDoTreinadorMl, alteradoEm: proximoInstante(this.agora(), anterior?.alteradoEm), situacao: 'LOCAL' };
      await this.gravarJson('preferenciaDeAgua', preferencia);
      return preferencia;
    });
  }

  guardarPreferenciaDeAguaDoServidor(p: PreferenciaDeAgua): Promise<void> {
    return this.emFila(async () => {
      const atual = await this.lerJson<PreferenciaDeAguaLocal | null>('preferenciaDeAgua', null);
      // Escolha do aluno ainda não enviada não é pisada, mas a meta do treinador (só leitura) sempre acompanha o servidor.
      if (atual?.situacao === 'LOCAL') {
        if (p.metaDoTreinadorMl !== undefined) await this.gravarJson('preferenciaDeAgua', { ...atual, metaDoTreinadorMl: p.metaDoTreinadorMl });
        return;
      }
      await this.gravarJson('preferenciaDeAgua', { recipientes: p.recipientes, metaMl: p.metaMl, metaDoTreinadorMl: p.metaDoTreinadorMl, alteradoEm: atual?.alteradoEm ?? '', situacao: 'ENVIADO' });
    });
  }

  marcarPreferenciaDeAguaEnviada(alteradoEm: string): Promise<void> {
    return this.emFila(async () => {
      const atual = await this.lerJson<PreferenciaDeAguaLocal | null>('preferenciaDeAgua', null);
      if (atual && atual.situacao === 'LOCAL' && atual.alteradoEm === alteradoEm) {
        await this.gravarJson('preferenciaDeAgua', { ...atual, situacao: 'ENVIADO' });
      }
    });
  }

  // ---- Cardio (depósito próprio, mesma fila de envio) ----

  listarCardios(): Promise<RegistroCardioLocal[]> {
    return this.emFila(() => this.lerJson<RegistroCardioLocal[]>('registrosCardio', []));
  }

  registrarCardio(dados: DadosCardio): Promise<RegistroCardioLocal> {
    return this.emFila(async () => {
      const lista = await this.lerJson<RegistroCardioLocal[]>('registrosCardio', []);
      const chave = chaveDosDadosDoCardio(dados);
      const i = lista.findIndex((r) => chaveDoCardio(r) === chave);
      const registro = registroDeCardioLocal(dados, i >= 0 ? lista[i] : null, this.novoId, this.agora());
      if (i >= 0) lista[i] = registro;
      else lista.push(registro);
      await this.gravarJson('registrosCardio', lista);
      return registro;
    });
  }

  pendentesCardios(limite = 100): Promise<RegistroCardioLocal[]> {
    return this.emFila(async () => {
      const lista = await this.lerJson<RegistroCardioLocal[]>('registrosCardio', []);
      return lista
        .filter((r) => r.situacao === 'LOCAL')
        .sort((a, b) => a.alteradoEm.localeCompare(b.alteradoEm))
        .slice(0, limite);
    });
  }

  aplicarResultadosCardios(enviados: Pick<RegistroCardioLocal, 'id' | 'alteradoEm'>[], resultados: ResultadoEnvio[]): Promise<void> {
    return this.emFila(async () => {
      const lista = await this.lerJson<RegistroCardioLocal[]>('registrosCardio', []);
      const enviadoEm = new Map(enviados.map((e) => [e.id, e.alteradoEm]));
      const porId = new Map(resultados.map((r) => [r.id, r]));
      for (const r of lista) {
        const resultado = porId.get(r.id);
        if (!resultado || r.situacao !== 'LOCAL' || enviadoEm.get(r.id) !== r.alteradoEm) continue;
        if (resultado.situacao === 'RECUSADO') {
          r.situacao = 'FALHOU';
          r.motivo = resultado.motivo ?? 'Recusado pelo servidor.';
        } else {
          r.situacao = 'ENVIADO';
          r.motivo = null;
        }
      }
      const limite = limiteGuardados(this.agora());
      await this.gravarJson('registrosCardio', lista.filter((r) => r.situacao !== 'ENVIADO' || r.data >= limite));
    });
  }

  recusarPendentesDosCardios(motivo: string): Promise<void> {
    return this.emFila(async () => {
      const lista = await this.lerJson<RegistroCardioLocal[]>('registrosCardio', []);
      for (const r of lista) {
        if (r.situacao === 'LOCAL') {
          r.situacao = 'FALHOU';
          r.motivo = motivo;
        }
      }
      await this.gravarJson('registrosCardio', lista);
    });
  }

  lerCardioEmAndamento(): Promise<CardioEmAndamento | null> {
    return this.emFila(() => this.lerJson<CardioEmAndamento | null>('cardioEmAndamento', null));
  }

  salvarCardioEmAndamento(emAndamento: CardioEmAndamento | null): Promise<void> {
    return this.emFila(() => this.gravarJson('cardioEmAndamento', emAndamento));
  }

  // ---- Conclusões do treino (depósito próprio, mesma fila de envio) ----

  listarSessoesConcluidas(): Promise<RegistroSessaoConcluidaLocal[]> {
    return this.emFila(() => this.lerJson<RegistroSessaoConcluidaLocal[]>('sessoesConcluidas', []));
  }

  registrarSessaoConcluida(dados: DadosSessaoConcluida): Promise<RegistroSessaoConcluidaLocal> {
    return this.emFila(async () => {
      const lista = await this.lerJson<RegistroSessaoConcluidaLocal[]>('sessoesConcluidas', []);
      const chave = chaveDaSessaoConcluida(dados);
      const i = lista.findIndex((r) => chaveDaSessaoConcluida(r) === chave);
      const anterior = i >= 0 ? lista[i] : null;
      const registro: RegistroSessaoConcluidaLocal = {
        ...dados,
        nome: dados.nome ?? null,
        inicioEm: dados.inicioEm ?? null,
        esforco: dados.esforco ?? null,
        id: anterior?.id ?? this.novoId(),
        alteradoEm: proximoInstante(this.agora(), anterior?.alteradoEm),
        situacao: 'LOCAL',
        motivo: null,
      };
      if (i >= 0) lista[i] = registro;
      else lista.push(registro);
      await this.gravarJson('sessoesConcluidas', lista);
      return registro;
    });
  }

  pendentesSessoesConcluidas(limite = 300): Promise<RegistroSessaoConcluidaLocal[]> {
    return this.emFila(async () => {
      const lista = await this.lerJson<RegistroSessaoConcluidaLocal[]>('sessoesConcluidas', []);
      return lista
        .filter((r) => r.situacao === 'LOCAL')
        .sort((a, b) => a.alteradoEm.localeCompare(b.alteradoEm))
        .slice(0, limite);
    });
  }

  aplicarResultadosSessoesConcluidas(
    enviados: Pick<RegistroSessaoConcluidaLocal, 'id' | 'alteradoEm'>[],
    resultados: ResultadoEnvio[],
  ): Promise<void> {
    return this.emFila(async () => {
      const lista = await this.lerJson<RegistroSessaoConcluidaLocal[]>('sessoesConcluidas', []);
      const enviadoEm = new Map(enviados.map((e) => [e.id, e.alteradoEm]));
      const porId = new Map(resultados.map((r) => [r.id, r]));
      for (const r of lista) {
        const resultado = porId.get(r.id);
        if (!resultado || r.situacao !== 'LOCAL' || enviadoEm.get(r.id) !== r.alteradoEm) continue;
        if (resultado.situacao === 'RECUSADO') {
          r.situacao = 'FALHOU';
          r.motivo = resultado.motivo ?? 'Recusado pelo servidor.';
        } else {
          r.situacao = 'ENVIADO';
          r.motivo = null;
        }
      }
      const limite = limiteGuardados(this.agora());
      await this.gravarJson(
        'sessoesConcluidas',
        lista.filter((r) => r.situacao !== 'ENVIADO' || r.data >= limite),
      );
    });
  }

  descartarSessoesConcluidasAntesDe(limite: string): Promise<number> {
    return this.emFila(async () => {
      const lista = await this.lerJson<RegistroSessaoConcluidaLocal[]>('sessoesConcluidas', []);
      const ficam = lista.filter((r) => r.situacao !== 'LOCAL' || r.data >= limite);
      if (ficam.length !== lista.length) await this.gravarJson('sessoesConcluidas', ficam);
      return lista.length - ficam.length;
    });
  }

  // ---- Notas dos exercícios (depósito próprio, mesma fila de envio) ----

  listarNotas(): Promise<RegistroNotaLocal[]> {
    return this.emFila(() => this.lerJson<RegistroNotaLocal[]>('notasDeExercicio', []));
  }

  registrarNota(dados: DadosNota): Promise<RegistroNotaLocal | null> {
    return this.emFila(async () => {
      const lista = await this.lerJson<RegistroNotaLocal[]>('notasDeExercicio', []);
      const chave = chaveDaNota(dados);
      const i = lista.findIndex((r) => chaveDaNota(r) === chave);
      const anterior = i >= 0 ? lista[i] : null;
      if (!anterior && dados.texto === null) return null;
      const registro: RegistroNotaLocal = {
        ...dados,
        id: anterior?.id ?? this.novoId(),
        alteradoEm: proximoInstante(this.agora(), anterior?.alteradoEm),
        situacao: 'LOCAL',
        motivo: null,
      };
      if (i >= 0) lista[i] = registro;
      else lista.push(registro);
      await this.gravarJson('notasDeExercicio', lista);
      return registro;
    });
  }

  pendentesNotas(limite = 300): Promise<RegistroNotaLocal[]> {
    return this.emFila(async () => {
      const lista = await this.lerJson<RegistroNotaLocal[]>('notasDeExercicio', []);
      return lista
        .filter((r) => r.situacao === 'LOCAL')
        .sort((a, b) => a.alteradoEm.localeCompare(b.alteradoEm))
        .slice(0, limite);
    });
  }

  aplicarResultadosNotas(enviados: Pick<RegistroNotaLocal, 'id' | 'alteradoEm'>[], resultados: ResultadoEnvio[]): Promise<void> {
    return this.emFila(async () => {
      const lista = await this.lerJson<RegistroNotaLocal[]>('notasDeExercicio', []);
      const enviadoEm = new Map(enviados.map((e) => [e.id, e.alteradoEm]));
      const porId = new Map(resultados.map((r) => [r.id, r]));
      for (const r of lista) {
        const resultado = porId.get(r.id);
        if (!resultado || r.situacao !== 'LOCAL' || enviadoEm.get(r.id) !== r.alteradoEm) continue;
        if (resultado.situacao === 'RECUSADO') {
          r.situacao = 'FALHOU';
          r.motivo = resultado.motivo ?? 'Recusado pelo servidor.';
        } else {
          r.situacao = 'ENVIADO';
          r.motivo = null;
        }
      }
      const limite = limiteGuardados(this.agora());
      await this.gravarJson('notasDeExercicio', lista.filter((r) => r.situacao !== 'ENVIADO' || r.data >= limite));
    });
  }

  apagarNotasDoTreino(treino: { planoVersaoId: string; sessaoUid: string; data: string }): Promise<number> {
    return this.emFila(async () => {
      const lista = await this.lerJson<RegistroNotaLocal[]>('notasDeExercicio', []);
      let n = 0;
      for (const r of lista) {
        if (r.planoVersaoId !== treino.planoVersaoId || r.sessaoUid !== treino.sessaoUid || r.data !== treino.data || r.texto === null) continue;
        r.texto = null;
        r.alteradoEm = proximoInstante(this.agora(), r.alteradoEm);
        r.situacao = 'LOCAL';
        r.motivo = null;
        n++;
      }
      if (n) await this.gravarJson('notasDeExercicio', lista);
      return n;
    });
  }

  lerUltimasNotas(): Promise<UltimaNota[]> {
    return this.emFila(() => this.lerJson<UltimaNota[]>('ultimasNotas', []));
  }

  salvarUltimasNotas(ultimas: UltimaNota[]): Promise<void> {
    return this.emFila(() => this.gravarJson('ultimasNotas', ultimas));
  }

  lerPlacas(): Promise<unknown> {
    return this.emFila(() => this.lerJson<unknown>('placasDoAluno', null));
  }

  salvarPlacas(placas: PlacasSalvas): Promise<void> {
    return this.emFila(() => this.gravarJson('placasDoAluno', placas));
  }

  lerAparelhos(): Promise<AparelhoLocal[]> {
    return this.emFila(async () => lerAparelhosLocais(await this.lerJson<unknown>('aparelhos', [])));
  }

  alterarAparelhos(mudar: (atuais: AparelhoLocal[]) => AparelhoLocal[]): Promise<AparelhoLocal[]> {
    return this.emFila(async () => {
      if (this.encerrado) return [];
      const novos = mudar(lerAparelhosLocais(await this.lerJson<unknown>('aparelhos', [])));
      await this.gravarJson('aparelhos', novos);
      return novos;
    });
  }

  // ---- Fila de mídia do treino (só no aparelho; o envio espera a sessão concluída ser aceita) ----

  listarMidias(): Promise<MidiaPendente[]> {
    return this.emFila(() => this.lerJson<MidiaPendente[]>('midias', []));
  }

  adicionarMidia(dados: DadosMidia): Promise<MidiaPendente> {
    return this.emFila(async () => {
      const agora = this.agora();
      // Aproveita para tirar o que é de mais de 60 dias, como as demais marcas do aparelho.
      const limite = limiteGuardados(agora);
      const lista = (await this.lerJson<MidiaPendente[]>('midias', [])).filter((m) => m.criadaEm.slice(0, 10) >= limite);
      const midia: MidiaPendente = { ...dados, id: this.novoId(), estado: 'aguardando', tentativas: 0, proximaTentativaEm: null, motivo: null, criadaEm: agora.toISOString() };
      lista.push(midia);
      await this.gravarJson('midias', lista);
      return midia;
    });
  }

  midiasParaEnviar(agoraIso: string, limite = 3): Promise<MidiaPendente[]> {
    return this.emFila(async () => {
      const aceitas = new Set(
        (await this.lerJson<RegistroSessaoConcluidaLocal[]>('sessoesConcluidas', [])).filter((s) => s.situacao === 'ENVIADO').map((s) => s.id),
      );
      return (await this.lerJson<MidiaPendente[]>('midias', []))
        .filter((m) => m.estado === 'aguardando' && aceitas.has(m.sessaoConcluidaId) && (!m.proximaTentativaEm || m.proximaTentativaEm <= agoraIso))
        .sort((a, b) => a.criadaEm.localeCompare(b.criadaEm))
        .slice(0, limite);
    });
  }

  atualizarMidia(id: string, mudanca: MudancaDaMidia): Promise<void> {
    return this.emFila(async () => {
      const lista = await this.lerJson<MidiaPendente[]>('midias', []);
      const m = lista.find((x) => x.id === id);
      if (!m) return;
      Object.assign(m, mudanca);
      await this.gravarJson('midias', lista);
    });
  }

  recolocarMidiasEnviando(): Promise<number> {
    return this.emFila(async () => {
      const lista = await this.lerJson<MidiaPendente[]>('midias', []);
      const presas = lista.filter((m) => m.estado === 'enviando');
      for (const m of presas) m.estado = 'aguardando';
      if (presas.length) await this.gravarJson('midias', lista);
      return presas.length;
    });
  }

  reenviarMidia(id: string): Promise<boolean> {
    return this.emFila(async () => {
      const lista = await this.lerJson<MidiaPendente[]>('midias', []);
      const m = lista.find((x) => x.id === id);
      if (!m || m.estado !== 'falhou') return false;
      Object.assign(m, { estado: 'aguardando', tentativas: 0, proximaTentativaEm: null, motivo: null });
      await this.gravarJson('midias', lista);
      return true;
    });
  }

  removerMidia(id: string): Promise<MidiaPendente | null> {
    return this.emFila(async () => {
      const lista = await this.lerJson<MidiaPendente[]>('midias', []);
      const achada = lista.find((x) => x.id === id) ?? null;
      if (achada) await this.gravarJson('midias', lista.filter((x) => x.id !== id));
      return achada;
    });
  }

  removerMidiasDaSessao(sessaoConcluidaId: string): Promise<MidiaPendente[]> {
    return this.emFila(async () => {
      const lista = await this.lerJson<MidiaPendente[]>('midias', []);
      const saem = lista.filter((x) => x.sessaoConcluidaId === sessaoConcluidaId);
      if (saem.length) await this.gravarJson('midias', lista.filter((x) => x.sessaoConcluidaId !== sessaoConcluidaId));
      return saem;
    });
  }

  // ---- Início do treino (só no aparelho, fora da fila) ----

  apagarInicioDoTreino(chave: string): Promise<void> {
    return this.emFila(async () => {
      const inicios = await this.lerJson<Record<string, string>>('iniciosDeTreino', {});
      if (!(chave in inicios)) return;
      delete inicios[chave];
      await this.gravarJson('iniciosDeTreino', inicios);
    });
  }

  lerIniciosDoTreino(): Promise<Record<string, string>> {
    return this.emFila(() => this.lerJson<Record<string, string>>('iniciosDeTreino', {}));
  }

  marcarInicioDoTreino(chave: string, instanteIso: string): Promise<string> {
    return this.emFila(async () => {
      const inicios = await this.lerJson<Record<string, string>>('iniciosDeTreino', {});
      if (inicios[chave]) return inicios[chave];
      // Aproveita para tirar os de mais de 60 dias, como as demais marcas do aparelho.
      const limite = limiteGuardados(this.agora());
      for (const k of Object.keys(inicios)) if (dataDaChaveDeInicio(k) < limite) delete inicios[k];
      inicios[chave] = instanteIso;
      await this.gravarJson('iniciosDeTreino', inicios);
      return instanteIso;
    });
  }

  inicioDoTreino(chave: string): Promise<string | null> {
    return this.emFila(async () => (await this.lerJson<Record<string, string>>('iniciosDeTreino', {}))[chave] ?? null);
  }

  reenviarRecusadosDaPastaConcluida(conclusoesDesde: string): Promise<number> {
    return this.emFila(async () => {
      type Item = { situacao: SituacaoLocal; motivo: string | null };
      let n = 0;
      const voltar = async <T extends Item>(nome: string, recusado: (r: T) => boolean) => {
        const lista = await this.lerJson<T[]>(nome, []);
        const voltam = lista.filter((r) => r.situacao === 'FALHOU' && recusado(r));
        for (const r of voltam) Object.assign(r, { situacao: 'LOCAL', motivo: null });
        if (voltam.length) await this.gravarJson(nome, lista);
        n += voltam.length;
      };
      const porPasta = (r: Item) => r.motivo === RECUSA_DE_PASTA_CONCLUIDA;
      const treinos = new Set((await this.lerJson<RegistroLocal[]>('registros', []))
        .filter((r) => r.situacao === 'FALHOU' && porPasta(r)).map(chaveDaSessaoConcluida));
      // A conclusão primeiro: se o app fechar no meio, a série ainda marcada como recusada a traz na próxima abertura.
      await voltar<RegistroSessaoConcluidaLocal>('sessoesConcluidas', (r) => r.motivo === RECUSA_SEM_SERIES && r.data >= conclusoesDesde && treinos.has(chaveDaSessaoConcluida(r)));
      for (const nome of ['registros', 'registrosMobilidade', 'registrosCardio']) await voltar(nome, porPasta);
      return n;
    });
  }

  reenviarFalhas(): Promise<number> {
    return this.emFila(async () => {
      let n = 0;
      for (const nome of ['registros', 'registrosMobilidade', 'sessoesConcluidas', 'registrosAgua', 'marcacoesDaDieta', 'notasDeExercicio', 'registrosCardio']) {
        const lista = await this.lerJson<{ situacao: SituacaoLocal; motivo: string | null }[]>(nome, []);
        let mudou = false;
        for (const r of lista) {
          if (r.situacao === 'FALHOU') {
            r.situacao = 'LOCAL';
            r.motivo = null;
            n++;
            mudou = true;
          }
        }
        if (mudou) await this.gravarJson(nome, lista);
      }
      const aparelhos = lerAparelhosLocais(await this.lerJson<unknown>('aparelhos', []));
      const falhos = aparelhos.filter((a) => a.situacao === 'FALHOU').length;
      if (falhos) await this.gravarJson('aparelhos', reenviarAparelhos(aparelhos));
      return n + falhos;
    });
  }

  apagarTudo(): Promise<void> {
    return this.emFila(async () => {
      this.encerrado = true;
      try {
        await apagarChavesDoUsuario(this.kv, this.usuarioId);
      } catch (erro) {
        // Não apagou: quem pediu continua na conta, então volta a gravar (nada se perde calado).
        this.encerrado = false;
        throw erro;
      }
    });
  }

  reterSoAFila(): Promise<number> {
    return this.emFila(async () => {
      // Repositório encerrado lê vazio: limpar de novo levaria a fila que acabou de ser guardada.
      if (this.encerrado) return 0;
      // A série recusada e o digitado ainda sem salvar também ficam (28/12): só existem aqui, e o aluno resolve ao voltar.
      const series = (await this.lerJson<RegistroLocal[]>('registros', [])).filter((r) => r.situacao !== 'ENVIADO');
      const digitado = podarRascunhos(await this.lerJson<unknown>('rascunhosDeSerie', {}), limiteGuardados(this.agora()));
      const digitados = Object.keys(digitado).length;
      const mobilidade = (await this.lerJson<RegistroMobilidadeLocal[]>('registrosMobilidade', [])).filter(
        (r) => r.situacao !== 'ENVIADO',
      );
      const notas = (await this.lerJson<RegistroNotaLocal[]>('notasDeExercicio', [])).filter((r) => r.situacao !== 'ENVIADO');
      const midias = (await this.lerJson<MidiaPendente[]>('midias', [])).filter((m) => m.estado !== 'enviada');
      const placas = lerPlacasSalvas(await this.lerJson<unknown>('placasDoAluno', null)).pendentes;
      // A sessão já aceita fica enquanto houver foto ou vídeo dela por enviar (a mídia só sai depois dela).
      const comMidia = new Set(midias.map((m) => m.sessaoConcluidaId));
      const conclusoes = (await this.lerJson<RegistroSessaoConcluidaLocal[]>('sessoesConcluidas', [])).filter(
        (r) => r.situacao !== 'ENVIADO' || comMidia.has(r.id),
      );
      const agua = (await this.lerJson<RegistroAguaLocal[]>('registrosAgua', [])).filter((r) => r.situacao !== 'ENVIADO');
      const marcacoes = (await this.lerJson<MarcacaoDoDiaLocal[]>('marcacoesDaDieta', [])).filter((r) => r.situacao !== 'ENVIADO');
      const cardios = (await this.lerJson<RegistroCardioLocal[]>('registrosCardio', [])).filter((r) => r.situacao !== 'ENVIADO');
      const preferenciaPendente = (await this.lerJson<PreferenciaDeMarcacaoLocal | null>('preferenciaDeMarcacao', null))?.situacao === 'LOCAL';
      const aguaPendente = (await this.lerJson<PreferenciaDeAguaLocal | null>('preferenciaDeAgua', null))?.situacao === 'LOCAL';
      const aparelhos = aparelhosRetidos(lerAparelhosLocais(await this.lerJson<unknown>('aparelhos', [])));
      const dores = await this.lerJson<DorRelatada[]>('doresRelatadas', []);
      const total = dores.length + series.length + mobilidade.length + conclusoes.length + agua.length + marcacoes.length + cardios.length + aparelhos.length + notas.length + midias.length + placas.length + digitados + (preferenciaPendente ? 1 : 0) + (aguaPendente ? 1 : 0);
      // Grava a fila e a marca antes de apagar o resto: uma falha no meio não perde registro. Os depósitos ficam
      // só com o que está LOCAL (um vazio sai de vez: a chave entra na lista do que fica e levaria os enviados junto).
      // O início do treino (`iniciosDeTreino`) não é fila: sai junto com o resto.
      if (total) {
        for (const [nome, lista] of [
          ['registros', series], ['registrosMobilidade', mobilidade], ['sessoesConcluidas', conclusoes], ['registrosAgua', agua],
          ['marcacoesDaDieta', marcacoes], ['aparelhos', aparelhos], ['registrosCardio', cardios],
          ['notasDeExercicio', notas], ['midias', midias], ['doresRelatadas', dores],
        ] as const) {
          if (lista.length) await this.kv.gravar(this.chave(nome), JSON.stringify(lista));
          else await this.kv.apagar([this.chave(nome)]);
        }
        if (placas.length) await this.kv.gravar(this.chave('placasDoAluno'), JSON.stringify({ porExercicio: {}, pendentes: placas }));
        else await this.kv.apagar([this.chave('placasDoAluno')]);
        if (digitados) await this.kv.gravar(this.chave('rascunhosDeSerie'), JSON.stringify(digitado));
        else await this.kv.apagar([this.chave('rascunhosDeSerie')]);
        // A preferência só fica se ainda não foi enviada; a enviada sai com o resto (o servidor a tem).
        if (!preferenciaPendente) await this.kv.apagar([this.chave('preferenciaDeMarcacao')]);
        if (!aguaPendente) await this.kv.apagar([this.chave('preferenciaDeAgua')]);
        // Reter de novo sem ter retomado (o "Sair" na pausa) não renova o prazo.
        const marca = await this.lerJson<MarcaDaFilaRetida | null>('filaRetida', null);
        await this.kv.gravar(this.chave('filaRetida'), JSON.stringify({ desde: marca?.desde ?? this.agora().toISOString() }));
      }
      this.encerrado = true;
      await apagarChavesDoUsuario(this.kv, this.usuarioId, total ? CHAVES_DA_FILA_RETIDA : []);
      return total;
    });
  }

  descartarFilaRetidaVencida(): Promise<SituacaoDaFilaRetida> {
    return this.emFila(async () => {
      const marca = await this.lerJson<MarcaDaFilaRetida | null>('filaRetida', null);
      if (!marca) return 'nenhuma';
      if (!filaRetidaVenceu(marca.desde, this.agora())) return 'retida';
      await apagarChavesDoUsuario(this.kv, this.usuarioId);
      return 'vencida';
    });
  }

  retomarFilaRetida(): Promise<boolean> {
    return this.emFila(async () => {
      if (this.encerrado || (await this.kv.ler(this.chave('filaRetida'))) === null) return false;
      await this.kv.apagar([this.chave('filaRetida')]);
      return true;
    });
  }

  async fechar(): Promise<void> {
    // Nada aberto: o AsyncStorage não tem conexão.
  }
}

/** Rascunho da atualização (ou da anamnese) no aparelho, guardado com o id da versão do questionário que o aluno estava respondendo. */
export interface RascunhoAtualizacao {
  questionarioVersaoId: string;
  respostas: RespostasAtualizacao;
  /**
   * Fotos tiradas e ainda não enviadas (só no celular): por pergunta, os nomes dos arquivos na pasta privada do app.
   * Sobem no envio da atualização; as já enviadas ficam em `respostas` como ids.
   */
  fotosLocais?: Record<string, string[]>;
  /** Só a anamnese (em páginas): a seção (índice em `secoes`) em que o aluno parou, para reabrir nela. */
  secao?: number;
}

/** Chaves que o repositório chave-valor usa para um usuário. */
export const prefixoDoUsuario = (usuarioId: string) => `treinos:${usuarioId}:`;

/**
 * O que não vai embora ao sair da conta: preferências de tela, "passeio pelo menu já visto" e o estado dos "Primeiros
 * passos" do Início (itens conferidos, "agora não", dispensado). São do usuário naquele aparelho, não têm dado pessoal, e
 * a pessoa não deve refazer a escolha, rever o passeio nem ver de novo um bloco que dispensou a cada entrada.
 * Os testes conferem as chaves reais (`chaveDasPreferencias`, `chavePasseio`, `chavePrimeirosPassos`).
 */
export const SOBREVIVEM_AO_SAIR: readonly string[] = ['preferencias', 'passeioVisto', 'primeirosPassos'];

/** O que fica no aparelho quando a sessão acaba: o que ainda não foi enviado (séries, mobilidade, conclusões, água, marcação da dieta, preferências, aparelhos, cardios, notas, placas e mídia do treino) e a marca com a data. */
/** Linha guardada antes de a marcação virar por refeição (sem `refeicoesMarcadas`): é descartada, nunca lida. */
const noFormatoAtual = (r: MarcacaoDoDiaLocal) => Array.isArray(r.refeicoesMarcadas);

export const CHAVES_DA_FILA_RETIDA: readonly string[] = ['registros', 'rascunhosDeSerie', 'registrosMobilidade', 'sessoesConcluidas', 'registrosAgua', 'marcacoesDaDieta', 'preferenciaDeMarcacao', 'preferenciaDeAgua', 'aparelhos', 'registrosCardio', 'notasDeExercicio', 'midias', 'placasDoAluno', 'doresRelatadas', 'filaRetida'];

/** Na sessão recusada ficam os aparelhos com edição ainda não enviada, sem as últimas montagens (o servidor as tem nas séries). */
export const aparelhosRetidos = (aparelhos: readonly AparelhoLocal[]): AparelhoLocal[] =>
  aparelhos.filter((a) => a.situacao !== 'ENVIADO')
    .map((a) => ({ ...a, ultimas: {}, ...(a.conflito && { conflito: { ...a.conflito, ultimas: {} } }) }));

/** `tambemFicam` = nomes (sem o prefixo do usuário) que `SOBREVIVEM_AO_SAIR` não cobre e que não devem sair. */
export async function apagarChavesDoUsuario(
  kv: ChaveValor,
  usuarioId: string,
  tambemFicam: readonly string[] = [],
): Promise<void> {
  const prefixo = prefixoDoUsuario(usuarioId);
  const ficam = new Set([...SOBREVIVEM_AO_SAIR, ...tambemFicam].map((nome) => `${prefixo}${nome}`));
  await kv.apagar((await kv.chaves()).filter((c) => c.startsWith(prefixo) && !ficam.has(c)));
}

export function paraEnvio(r: RegistroLocal): RegistroEnvio {
  return {
    id: r.id,
    planoVersaoId: r.planoVersaoId,
    sessaoUid: r.sessaoUid,
    exercicioUid: r.exercicioUid,
    // O exercício do dia (o principal ou a alternativa trocada); a API confere contra a versão e recusa o que não é dela.
    exercicioId: r.exercicioId ?? null,
    serieUid: r.serieUid,
    data: r.data,
    carga: r.carga,
    repeticoes: r.repeticoes,
    concluida: r.concluida,
    observacao: r.observacao,
    alteradoNoAparelhoEm: r.alteradoEm,
    etapas: r.etapas ?? null,
    referenciaCarga: r.referenciaCarga ?? null,
    referenciaOrigem: r.referenciaOrigem ?? null,
    // `?? null`: registro guardado antes das placas (web) não tem os campos.
    placas: r.placas ?? null,
    pesoDaPlacaKg: r.pesoDaPlacaKg ?? null,
    cargaExtra: r.cargaExtra ?? null,
    montagem: r.montagem ?? null,
  };
}

/** Sem batimento nem calorias (D15). */
export function paraEnvioCardio(r: RegistroCardioLocal): RegistroCardio {
  return {
    id: r.id,
    data: r.data,
    tipo: r.tipo,
    planoVersaoId: r.planoVersaoId,
    sessaoUid: r.sessaoUid,
    exercicioUid: r.exercicioUid,
    serieUid: r.serieUid,
    exercicioId: r.exercicioId,
    duracaoSeg: r.duracaoSeg,
    distanciaM: r.distanciaM,
    inclinacao: r.inclinacao,
    nivel: r.nivel,
    andares: r.andares,
    esforco: r.esforco,
    removido: r.removido,
    alteradoNoAparelhoEm: r.alteradoEm,
  };
}

export function paraEnvioMobilidade(r: RegistroMobilidadeLocal): RegistroMobilidadeEnvio {
  return {
    id: r.id,
    planoVersaoId: r.planoVersaoId,
    secaoUid: r.secaoUid,
    itemUid: r.itemUid,
    data: r.data,
    feito: r.feito,
    alteradoNoAparelhoEm: r.alteradoEm,
  };
}

export function paraEnvioSessaoConcluida(r: RegistroSessaoConcluidaLocal): RegistroSessaoConcluidaEnvio {
  return {
    id: r.id,
    planoVersaoId: r.planoVersaoId,
    sessaoUid: r.sessaoUid,
    data: r.data,
    concluida: r.concluida,
    resultado: r.resultado,
    duracaoSegundos: r.duracaoSegundos,
    comentario: r.comentario,
    // `?? null`: o JSON guardado antes dos campos novos (web) não os tem.
    nome: r.nome ?? null,
    inicioEm: r.inicioEm ?? null,
    esforco: r.esforco ?? null,
    alteradoNoAparelhoEm: r.alteradoEm,
  };
}

export function paraEnvioNota(r: RegistroNotaLocal): RegistroNotaEnvio {
  return {
    id: r.id,
    planoVersaoId: r.planoVersaoId,
    sessaoUid: r.sessaoUid,
    exercicioUid: r.exercicioUid,
    exercicioId: r.exercicioId ?? null,
    data: r.data,
    texto: r.texto,
    alteradoNoAparelhoEm: r.alteradoEm,
  };
}

/** Sem `registros` (dia gravado antes das marcações) o campo nem vai: `[]` zeraria o dia no servidor. */
export function paraEnvioAgua(r: RegistroAguaLocal): RegistroAguaEnvio {
  const envio: RegistroAguaEnvio = { id: r.id, data: r.data, aguaMl: r.aguaMl, alteradoNoAparelhoEm: r.alteradoEm };
  return r.registros ? { ...envio, registros: r.registros } : envio;
}

export function paraEnvioMarcacaoDoDia(r: MarcacaoDoDiaLocal): MarcacaoDoDiaEnvio {
  return { id: r.id, data: r.data, refeicoesMarcadas: r.refeicoesMarcadas, refeicoes: r.refeicoes, alteradoNoAparelhoEm: r.alteradoEm };
}
