import { ErroApi } from '../api/cliente';
import { anotarEnvio, aposEnvio, edicoesPendentes, type EdicaoDoAparelho, type ResultadoDoAparelho } from '../dominio/aparelhoSincronizado';
import { ehRetornoDesligado } from '../dominio/retornoDesligado';
import { ehContratoPendente } from '../dominio/travaDoContrato';
import { ehRotaNovaIndisponivel } from '../dominio/rotaNovaIndisponivel';
import type { LoteResponse, MarcacaoDoDiaEnvio, PreferenciaDeAguaEnvio, PreferenciaDeMarcacaoEnvio, RegistroAguaEnvio, RegistroEnvio, RegistroMobilidadeEnvio, RegistroNotaEnvio, RegistroSessaoConcluidaEnvio, RegistroCardio, DorRelatada } from '../api/tipos';
import { paraEnvio, paraEnvioAgua, paraEnvioCardio, paraEnvioMarcacaoDoDia, paraEnvioMobilidade, paraEnvioNota, paraEnvioSessaoConcluida, type RepositorioLocal } from './repositorioLocal';

export type ResultadoSincronizacao =
  | { tipo: 'ok'; enviados: number }
  /** Sem rede, servidor fora ou erro 5xx: tudo continua LOCAL para a próxima tentativa. */
  | { tipo: 'semConexao' }
  /** O servidor recusou o lote inteiro (4xx): marca para o aluno ver e tentar de novo. */
  | { tipo: 'erro'; mensagem: string }
  | { tipo: 'emAndamento' };

/** Espera entre tentativas depois de falha de rede: 5 s, 15 s, 60 s e depois 5 min. */
export const ESPERAS_MS = [5_000, 15_000, 60_000, 300_000];

const LOTE = 300;
/** O servidor aceita até 100 dias por envio de marcação da dieta. */
const LOTE_DA_MARCACAO = 100;

/** O servidor aceita até 100 aparelhos por envio. */
const LOTE_DOS_APARELHOS = 100;
/** O servidor aceita até 100 cardios por envio. */
const LOTE_DOS_CARDIOS = 100;

/** Código que a API devolve (403) quando o plano da consultoria não inclui a mobilidade. */
const FORA_DO_PLANO = 'FUNCIONALIDADE_FORA_DO_PLANO';
/** O que o aluno lê: neutro, sem falar de plano nem de código de erro. */
export const MOTIVO_MOBILIDADE_FORA_DO_PLANO = 'Não foi possível enviar esta marcação agora. Fale com o seu treinador.';

/** O que o aluno lê quando o servidor recusa a rota da marcação (403): neutro, sem código nem plano. */
export const MOTIVO_MARCACAO_RECUSADA = 'Não foi possível enviar esta marcação agora. Fale com o seu treinador.';

/** O que o aluno lê quando o servidor recusa o envio do cardio (403): neutro, sem código nem plano. */
export const MOTIVO_CARDIO_RECUSADO = 'Não foi possível enviar este cardio agora. Fale com o seu treinador.';

/** As conclusões do treino na fila: a rota de envio e o estado da chave "Concluir treino". */
export interface EnvioDeConclusoes {
  enviar: (registros: RegistroSessaoConcluidaEnvio[]) => Promise<LoteResponse>;
  /** Valor ATUAL da chave, lido a cada ciclo (nunca capturado na criação). Desligada: as conclusões nem são tentadas. */
  ligada: () => boolean;
  /** Chamado quando o envio recebe o 503 `RETORNO_INDISPONIVEL`: a chave passa a valer desligada já neste instante. */
  aoDesligar?: () => void;
}

/** Falta de rede, 5xx, 401 e a trava do contrato: fica LOCAL e o ciclo tenta de novo depois (rota nova ausente não). */
const interrompeOCiclo = (erro: unknown) =>
  erro instanceof ErroApi && (erro.semConexao || erro.status >= 500 || erro.status === 401 || ehContratoPendente(erro)) && !ehRotaNovaIndisponivel(erro);

/**
 * Envia os registros LOCAL em lotes de até 300, os mais antigos primeiro, e aplica a resposta: ACEITO e
 * IGNORADO_ANTIGO viram ENVIADO; RECUSADO vira FALHOU com o motivo. Uma sincronização por vez.
 *
 * A fila é uma só: no mesmo ciclo vão primeiro as séries de treino, depois os itens de mobilidade marcados, a água do
 * dia e por último os treinos concluídos (cada um na sua rota, com o mesmo formato de resposta). Mobilidade fora do plano (403
 * `FUNCIONALIDADE_FORA_DO_PLANO`) vira FALHOU com o motivo, em vez de tentar de novo em laço, e nunca encerra a sessão.
 *
 * As notas dos exercícios (D5) vão depois das conclusões, com a mesma chave ("Concluir treino" desligado = ficam LOCAL) e o
 * mesmo 503 `RETORNO_INDISPONIVEL`. Rota que o servidor ainda não tem (404/405/501/503: o app sai antes do deploy, D13) não é
 * recusa: as notas ficam LOCAL, a sincronização segue `ok` e nada mais da fila trava.
 *
 * "Concluir treino" desligado (chave `ligada()` falsa) não é falha da conclusão: as conclusões ficam LOCAL como estão e
 * o ciclo nem as tenta. O 503 `RETORNO_INDISPONIVEL` em pleno envio é a mesma coisa: avisa `aoDesligar`, a conclusão que
 * provocou o 503 continua LOCAL, não há segunda tentativa no ciclo e séries e mobilidade não são afetadas. Quando a chave
 * volta, o próximo ciclo as envia com o mesmo `id`.
 *
 * Os aparelhos do aluno (E1 1C) vão por último (um 5xx deles não segura o treino), um estado por aparelho: aceito fica
 * ENVIADO, versão antiga vira CONFLITO para o aluno escolher. Sem conexão continua LOCAL.
 *
 * Os cardios são o último depósito do ciclo (um 5xx deles não segura o treino). Rota ainda inexistente = ficam LOCAL; 403
 * (fora a trava do contrato) = FALHOU, sem repetir em laço.
 */
export class Sincronizador {
  private rodando: Promise<ResultadoSincronizacao> | null = null;

  constructor(
    private readonly repositorio: RepositorioLocal,
    private readonly enviar: (registros: RegistroEnvio[]) => Promise<LoteResponse>,
    private readonly enviarMobilidade: (registros: RegistroMobilidadeEnvio[]) => Promise<LoteResponse>,
    /** Sem ela as conclusões ficam na fila (os testes das séries e da mobilidade não a usam). */
    private readonly conclusoes?: EnvioDeConclusoes,
    /** Sem ela a água fica na fila (os testes que não a usam). */
    private readonly enviarAgua?: (registros: RegistroAguaEnvio[]) => Promise<LoteResponse>,
    /** Sem ela as notas ficam na fila. Só vão com a chave de `conclusoes` ligada. */
    private readonly enviarNotas?: (registros: RegistroNotaEnvio[]) => Promise<LoteResponse>,
    /** Sem ela a marcação da dieta fica na fila. */
    private readonly enviarMarcacoes?: (registros: MarcacaoDoDiaEnvio[]) => Promise<LoteResponse>,
    /** Sem ela a preferência "Marcar alimentos da dieta" fica LOCAL. */
    private readonly enviarPreferencia?: (preferencia: PreferenciaDeMarcacaoEnvio) => Promise<void>,
    /** Sem ela os recipientes e a meta da água ficam LOCAL. */
    private readonly enviarPreferenciaDeAgua?: (preferencia: PreferenciaDeAguaEnvio) => Promise<void>,
    /** Sem ela os aparelhos ficam LOCAL. */
    private readonly enviarAparelhos?: (edicoes: EdicaoDoAparelho[]) => Promise<{ resultados: ResultadoDoAparelho[] }>,
    /** Sem ela os cardios ficam LOCAL. */
    private readonly enviarCardios?: (registros: RegistroCardio[]) => Promise<LoteResponse>,
    /** Sem ela os relatos de dor ficam LOCAL. */
    private readonly enviarDor?: (dor: DorRelatada) => Promise<void>,
  ) {}

  /** Há um envio em andamento: quem chamar agora só espera por ele. */
  get emAndamento(): boolean {
    return this.rodando !== null;
  }

  sincronizar(): Promise<ResultadoSincronizacao> {
    if (this.rodando) return this.rodando;
    this.rodando = this.executar().finally(() => {
      this.rodando = null;
    });
    return this.rodando;
  }

  private async executar(): Promise<ResultadoSincronizacao> {
    const series = await this.enviarEmLotes(
      (limite) => this.repositorio.pendentes(limite),
      (lote) => this.enviar(lote.map(paraEnvio)),
      (lote, resposta) => this.repositorio.aplicarResultados(lote, resposta.resultados),
    );
    if (series.tipo !== 'ok') return series;
    const mobilidade = await this.enviarEmLotes(
      (limite) => this.repositorio.pendentesMobilidade(limite),
      (lote) => this.enviarMobilidade(lote.map(paraEnvioMobilidade)),
      (lote, resposta) => this.repositorio.aplicarResultadosMobilidade(lote, resposta.resultados),
      (erro) =>
        erro.status === 403 && erro.codigo === FORA_DO_PLANO
          ? this.repositorio.recusarPendentesDaMobilidade(MOTIVO_MOBILIDADE_FORA_DO_PLANO).then(() => true)
          : Promise.resolve(false),
    );
    if (mobilidade.tipo !== 'ok') return mobilidade;
    const enviarAgua = this.enviarAgua;
    let agua: ResultadoSincronizacao = { tipo: 'ok', enviados: 0 };
    if (enviarAgua) {
      agua = await this.enviarEmLotes(
        (limite) => this.repositorio.pendentesAgua(limite),
        (lote) => enviarAgua(lote.map(paraEnvioAgua)),
        (lote, resposta) => this.repositorio.aplicarResultadosAgua(lote, resposta.resultados),
      );
      if (agua.tipo !== 'ok') return agua;
    }
    const enviarMarcacoes = this.enviarMarcacoes;
    let marcacoes: ResultadoSincronizacao = { tipo: 'ok', enviados: 0 };
    if (enviarMarcacoes) {
      marcacoes = await this.enviarEmLotes(
        (limite) => this.repositorio.pendentesMarcacoesDaDieta(limite),
        (lote) => enviarMarcacoes(lote.map(paraEnvioMarcacaoDoDia)),
        (lote, resposta) => this.repositorio.aplicarResultadosMarcacoesDaDieta(lote, resposta.resultados),
        // 403 (conta com contrato vencido ou rota fora da lista): FALHOU com texto neutro, sem repetir em laço. Rota nova
        // que o servidor ainda não tem (APK antes do deploy): a fila fica como está e as outras seguem.
        (erro) =>
          erro instanceof ErroApi && erro.status === 403
            ? this.repositorio.recusarPendentesDasMarcacoes(MOTIVO_MARCACAO_RECUSADA).then(() => true)
            : Promise.resolve(ehRotaNovaIndisponivel(erro)),
        LOTE_DA_MARCACAO,
      );
      if (marcacoes.tipo !== 'ok') return marcacoes;
    }
    const preferencia = await this.enviarPreferenciaPendente(
      this.enviarPreferencia,
      () => this.repositorio.lerPreferenciaDeMarcacao(),
      (p) => ({ ativa: p.ativa, alteradoNoAparelhoEm: p.alteradoEm }),
      (alteradoEm) => this.repositorio.marcarPreferenciaDeMarcacaoEnviada(alteradoEm),
    );
    if (preferencia) return preferencia;
    const daAgua = await this.enviarPreferenciaPendente(
      this.enviarPreferenciaDeAgua,
      () => this.repositorio.lerPreferenciaDeAgua(),
      (p) => ({ recipientes: p.recipientes, metaMl: p.metaMl, alteradoNoAparelhoEm: p.alteradoEm }),
      (alteradoEm) => this.repositorio.marcarPreferenciaDeAguaEnviada(alteradoEm),
    );
    if (daAgua) return daAgua;
    const envioDeConclusoes = this.conclusoes;
    let conclusoes: ResultadoSincronizacao = { tipo: 'ok', enviados: 0 };
    // A chave é lida aqui, a cada ciclo: desligada, as conclusões ficam LOCAL e a rota nem é chamada.
    // D1 (21/12): com série ainda na fila (mais de 20 lotes, ou marcada durante o envio), a conclusão espera o próximo ciclo:
    // o servidor recusa de vez (`SEM_SERIES_MARCADAS`) a conclusão que chega antes das séries dela.
    if (envioDeConclusoes?.ligada() && (await this.repositorio.pendentes(1)).length === 0) {
      conclusoes = await this.enviarEmLotes(
        (limite) => this.repositorio.pendentesSessoesConcluidas(limite),
        (lote) => envioDeConclusoes.enviar(lote.map(paraEnvioSessaoConcluida)),
        (lote, resposta) => this.repositorio.aplicarResultadosSessoesConcluidas(lote, resposta.resultados),
        // Antes do "5xx = sem conexão": este 503 é uma resposta de verdade (recurso desligado), não falta de rede.
        // Nada é marcado FALHOU: a conclusão continua LOCAL para ser enviada quando a chave voltar.
        async (erro) => {
          if (!ehRetornoDesligado(erro)) return false;
          envioDeConclusoes.aoDesligar?.();
          return true;
        },
      );
      if (conclusoes.tipo !== 'ok') return conclusoes;
    }
    const enviarNotas = this.enviarNotas;
    let notas: ResultadoSincronizacao = { tipo: 'ok', enviados: 0 };
    if (enviarNotas && envioDeConclusoes?.ligada()) {
      notas = await this.enviarEmLotes(
        (limite) => this.repositorio.pendentesNotas(limite),
        (lote) => enviarNotas(lote.map(paraEnvioNota)),
        (lote, resposta) => this.repositorio.aplicarResultadosNotas(lote, resposta.resultados),
        async (erro) => {
          if (ehRetornoDesligado(erro)) {
            envioDeConclusoes.aoDesligar?.();
            return true;
          }
          return ehRotaNovaIndisponivel(erro);
        },
      );
      if (notas.tipo !== 'ok') return notas;
    }
    const dosAparelhos = await this.enviarAparelhosPendentes();
    if (dosAparelhos) return dosAparelhos;
    const enviarCardios = this.enviarCardios;
    let cardios: ResultadoSincronizacao = { tipo: 'ok', enviados: 0 };
    // Com série ainda na fila, o cardio espera: excluído no servidor, ele desmarca a série e a edição mais velha seria ignorada.
    if (enviarCardios && (await this.repositorio.pendentes(1)).length === 0) {
      cardios = await this.enviarEmLotes(
        (limite) => this.repositorio.pendentesCardios(limite),
        (lote) => enviarCardios(lote.map(paraEnvioCardio)),
        (lote, resposta) => this.repositorio.aplicarResultadosCardios(lote, resposta.resultados),
        (erro) =>
          erro.status === 403 && !ehContratoPendente(erro)
            ? this.repositorio.recusarPendentesDosCardios(MOTIVO_CARDIO_RECUSADO).then(() => true)
            : Promise.resolve(ehRotaNovaIndisponivel(erro)),
        LOTE_DOS_CARDIOS,
      );
      if (cardios.tipo !== 'ok') return cardios;
    }
    const dasDores = await this.enviarDoresPendentes();
    if (dasDores) return dasDores;
    return { tipo: 'ok', enviados: series.enviados + mobilidade.enviados + agua.enviados + marcacoes.enviados + conclusoes.enviados + notas.enviados + cardios.enviados };
  }

  /**
   * Uma por vez, por último: recusa fica na fila (nada some calado) e não segura o resto.
   * shortcut: um relato recusado para sempre (teto, aluno inativo) é reenviado a cada sincronização e o erro volta; dar a ele o
   * estado FALHOU com "Descartar", como o das séries, se acontecer.
   */
  private async enviarDoresPendentes(): Promise<ResultadoSincronizacao | null> {
    if (!this.enviarDor) return null;
    let recusa: ResultadoSincronizacao | null = null;
    for (const dor of await this.repositorio.pendentesDor()) {
      try {
        await this.enviarDor(dor);
      } catch (erro) {
        if (interrompeOCiclo(erro)) return { tipo: 'semConexao' };
        recusa ??= { tipo: 'erro', mensagem: erro instanceof Error ? erro.message : 'Não foi possível enviar.' };
        continue;
      }
      await this.repositorio.removerDor(dor.pedidoId);
    }
    return recusa;
  }

  private async enviarAparelhosPendentes(): Promise<ResultadoSincronizacao | null> {
    if (!this.enviarAparelhos) return null;
    const edicoes = edicoesPendentes(await this.repositorio.lerAparelhos());
    for (let i = 0; i < edicoes.length; i += LOTE_DOS_APARELHOS) {
      const lote = edicoes.slice(i, i + LOTE_DOS_APARELHOS);
      await this.repositorio.alterarAparelhos((a) => anotarEnvio(a, lote));
      try {
        const { resultados } = await this.enviarAparelhos(lote);
        await this.repositorio.alterarAparelhos((a) => aposEnvio(a, lote, resultados));
      } catch (erro) {
        return interrompeOCiclo(erro) ? { tipo: 'semConexao' } : null;
      }
    }
    return null;
  }

  /**
   * Envia uma preferência (marcar alimentos, recipientes da água), se ainda LOCAL. Só falta de rede, 5xx, 401 e a trava do
   * contrato interrompem o ciclo (continua LOCAL); qualquer outra recusa (403, 400, rota nova ausente) deixa LOCAL e segue,
   * sem repetir em laço (só a próxima mudança ou o próximo ciclo a reenviam). Devolve o resultado só quando o ciclo deve parar.
   */
  private async enviarPreferenciaPendente<P extends { alteradoEm: string; situacao: string }, E>(
    enviar: ((envio: E) => Promise<void>) | undefined,
    ler: () => Promise<P | null>,
    paraEnvio: (p: P) => E,
    marcarEnviada: (alteradoEm: string) => Promise<void>,
  ): Promise<ResultadoSincronizacao | null> {
    if (!enviar) return null;
    const p = await ler();
    if (!p || p.situacao !== 'LOCAL') return null;
    try {
      await enviar(paraEnvio(p));
      await marcarEnviada(p.alteradoEm);
    } catch (erro) {
      if (interrompeOCiclo(erro)) return { tipo: 'semConexao' };
    }
    return null;
  }

  /**
   * Cada volta pega os mais antigos; para quando não sobra nada ou nada mais anda (evita laço infinito).
   * `tratarRecusa` (mobilidade e conclusões) trata a resposta que desliga o recurso: devolve `true` depois de tratar
   * (marcar o que ficou ou só avisar), e a fila daquele depósito encerra sem erro.
   */
  private async enviarEmLotes<T extends { id: string; alteradoEm: string }>(
    pendentes: (limite: number) => Promise<T[]>,
    enviar: (lote: T[]) => Promise<LoteResponse>,
    aplicar: (lote: T[], resposta: LoteResponse) => Promise<void>,
    tratarRecusa?: (erro: ErroApi) => Promise<boolean>,
    limiteDoLote = LOTE,
  ): Promise<ResultadoSincronizacao> {
    let enviados = 0;
    for (let volta = 0; volta < 20; volta++) {
      const lote = await pendentes(limiteDoLote);
      if (lote.length === 0) break;
      let resposta: LoteResponse;
      try {
        resposta = await enviar(lote);
      } catch (erro) {
        if (tratarRecusa && erro instanceof ErroApi && (await tratarRecusa(erro))) break;
        // A trava do contrato (403 `CONTRATO_PENDENTE`) não é recusa do registro: passa ao assinar. Fica LOCAL e tenta de novo
        // com a mesma espera da falta de rede (D19; as quatro rotas da fila já ficam livres nela, isto é só a rede de segurança).
        if (erro instanceof ErroApi && (erro.semConexao || erro.status >= 500 || erro.status === 401 || ehContratoPendente(erro))) {
          return { tipo: 'semConexao' };
        }
        return { tipo: 'erro', mensagem: erro instanceof Error ? erro.message : 'Não foi possível enviar.' };
      }
      await aplicar(lote, resposta);
      enviados += lote.length;
      if (lote.length < limiteDoLote) break;
    }
    return { tipo: 'ok', enviados };
  }
}
