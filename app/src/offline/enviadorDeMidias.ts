import { ErroApi } from '../api/cliente';
import { CODIGO_DE_OUTRA_CONTA } from '../api/dono';
import {
  destinoDaFalha,
  ESPERAS_DA_MIDIA_MS,
  ESPERA_ROTA_NOVA_MS,
  esperaDaMidia,
  MOTIVO_AGUARDANDO_SERVIDOR,
  MOTIVO_FALHOU,
  TENTATIVAS_MAXIMAS,
  type MidiaPendente,
} from '../dominio/midiaDoTreino';
import { ehRetornoDesligado } from '../dominio/retornoDesligado';
import { ehContratoPendente } from '../dominio/travaDoContrato';
import type { MudancaDaMidia, RepositorioLocal } from './repositorioLocal';

/** Falha do envio que não veio da API: `permanente` = sem remédio (o arquivo sumiu). Qualquer outra (bucket, rede) pede nova tentativa. */
export class ErroDeMidia extends Error {
  constructor(
    mensagem: string,
    readonly permanente = false,
  ) {
    super(mensagem);
    this.name = 'ErroDeMidia';
  }
}

type Travas = { request<T>(nome: string, opcoes: { ifAvailable: boolean }, tarefa: (trava: unknown) => Promise<T>): Promise<T> };

/** Na web, duas abas do mesmo aluno têm a mesma fila: só uma envia por vez. No nativo não há `navigator.locks`. */
function umaAbaPorVez(tarefa: () => Promise<number>): Promise<number> {
  const travas = (globalThis.navigator as { locks?: Travas } | undefined)?.locks;
  return travas ? travas.request('treinos:midias', { ifAvailable: true }, async (trava) => (trava ? tarefa() : 0)) : tarefa();
}

export interface OpcoesDoEnviadorDeMidias {
  /** Valor ATUAL da chave "Concluir treino", lido a cada ciclo: desligada, a mídia fica como está. */
  ligada: () => boolean;
  /** O envio recebeu o 503 `RETORNO_INDISPONIVEL`: a chave passa a valer desligada já. */
  aoDesligar?: () => void;
  agora?: () => Date;
  /** Chamado a cada mudança de estado de um item, para a tela acompanhar o envio. */
  aoMudar?: () => void;
}

/**
 * Fila de mídia do treino (D6), com a própria trava: um vídeo de 25 MB nunca segura o envio das séries (`Sincronizador`).
 * Só envia o que o servidor já pode receber (sessão concluída aceita, `midiasParaEnviar`), um item por vez, os mais
 * antigos primeiro. O que cada falha significa está em `destinoDaFalha`: rota nova ausente (404/405/501/503) devolve o item
 * a `aguardando` com espera maior e para o ciclo, sem tocar nas outras filas; 4xx de validação marca `falhou`; o resto
 * espera 30 s, 2 min, 10 min, 30 min, 2 h e, esgotadas as tentativas, `falhou`. O arquivo nunca vai a log.
 */
export class EnviadorDeMidias {
  private rodando: Promise<number> | null = null;

  constructor(
    private readonly repositorio: RepositorioLocal,
    private readonly enviar: (midia: MidiaPendente) => Promise<void>,
    private readonly opcoes: OpcoesDoEnviadorDeMidias,
  ) {}

  /** Quantas foram enviadas neste ciclo; quem chama com um já em andamento recebe o dele. */
  enviarPendentes(): Promise<number> {
    if (this.rodando) return this.rodando;
    this.rodando = umaAbaPorVez(() => this.executar()).finally(() => {
      this.rodando = null;
    });
    return this.rodando;
  }

  private async marcar(id: string, mudanca: MudancaDaMidia): Promise<void> {
    await this.repositorio.atualizarMidia(id, mudanca);
    this.opcoes.aoMudar?.();
  }

  private agora = () => (this.opcoes.agora ?? (() => new Date()))();
  private depoisDe = (ms: number) => new Date(this.agora().getTime() + ms).toISOString();

  private async executar(): Promise<number> {
    if (!this.opcoes.ligada()) return 0;
    // Com a trava acima nenhum envio está em curso: o que ficou `enviando` é de um app fechado no meio.
    await this.repositorio.recolocarMidiasEnviando();
    let enviadas = 0;
    for (let volta = 0; volta < 20; volta++) {
      const lote = await this.repositorio.midiasParaEnviar(this.agora().toISOString(), 3);
      if (lote.length === 0) break;
      for (const midia of lote) {
        await this.marcar(midia.id, { estado: 'enviando', motivo: null });
        try {
          await this.enviar(midia);
          await this.marcar(midia.id, { estado: 'enviada', motivo: null, proximaTentativaEm: null });
          enviadas++;
        } catch (erro) {
          if (await this.tratarFalha(midia, erro)) return enviadas;
        }
      }
    }
    return enviadas;
  }

  /** Devolve `true` quando o ciclo deve parar (tudo o que vem depois falharia igual). */
  private async tratarFalha(midia: MidiaPendente, erro: unknown): Promise<boolean> {
    if (ehRetornoDesligado(erro)) {
      this.opcoes.aoDesligar?.();
      await this.marcar(midia.id, { estado: 'aguardando' });
      return true;
    }
    if (ehContratoPendente(erro)) {
      // Não é recusa do arquivo: passa quando o aluno assinar. Mesma espera curta da falta de rede, sem gastar tentativa.
      await this.marcar(midia.id, { estado: 'aguardando', proximaTentativaEm: this.depoisDe(ESPERAS_DA_MIDIA_MS[0]), motivo: MOTIVO_AGUARDANDO_SERVIDOR });
      return true;
    }
    const erroApi = erro instanceof ErroApi ? erro : null;
    if (erroApi?.codigo === CODIGO_DE_OUTRA_CONTA) {
      // Não é recusa do arquivo: espera o dono entrar de novo, sem gastar tentativa.
      await this.marcar(midia.id, { estado: 'aguardando' });
      return true;
    }
    const permanente = erro instanceof ErroDeMidia && erro.permanente;
    const destino = destinoDaFalha({
      status: erroApi ? erroApi.status : null,
      semConexao: erroApi?.semConexao,
      permanente,
      motivo: permanente ? (erro as ErroDeMidia).message : undefined,
    });
    if (destino.tipo === 'rotaNova') {
      await this.marcar(midia.id, { estado: 'aguardando', proximaTentativaEm: this.depoisDe(ESPERA_ROTA_NOVA_MS), motivo: MOTIVO_AGUARDANDO_SERVIDOR });
      return true;
    }
    if (destino.tipo === 'falhou') {
      await this.marcar(midia.id, { estado: 'falhou', motivo: destino.motivo });
      return false;
    }
    const tentativas = midia.tentativas + 1;
    if (tentativas >= TENTATIVAS_MAXIMAS) {
      await this.marcar(midia.id, { estado: 'falhou', tentativas, motivo: MOTIVO_FALHOU });
      return false;
    }
    await this.marcar(midia.id, {
      estado: 'aguardando',
      tentativas,
      proximaTentativaEm: this.depoisDe(esperaDaMidia(tentativas)),
      motivo: MOTIVO_AGUARDANDO_SERVIDOR,
    });
    // Sem rede o próximo item cairia igual: o ciclo espera a próxima passada.
    return !!erroApi?.semConexao;
  }
}
