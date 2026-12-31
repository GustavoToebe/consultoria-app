import AsyncStorage from '@react-native-async-storage/async-storage';
import { ErroApi } from '@plataforma/web';

import { comoDono } from '../api/dono';
import { alterarModoDoEditorDaConta } from '../api/rotas';
import { ehModoDoEditor, type ModoDoEditor } from '../dominio/preferencias';

/**
 * Modo do editor de treino na conta (`docs/planos/modo-simples-padrao-e-conta.md`, 3.2). A escolha vale na hora pelo cache
 * local (as preferências do aparelho) e fica pendente até o `PUT /eu/modo-do-editor` dar certo; ao entrar e a cada boot a
 * pendência sai ANTES de o valor do `GET /eu` ser aplicado, e só sem pendência o servidor vence.
 *
 * shortcut: sem relógio de conflito, dois aparelhos mudando offline ficam com o último a sincronizar; trocar por relógio
 * por campo se isso incomodar.
 */

/** Chave local por usuário, ao lado de `treinos:<id>:preferencias`. */
export const chaveDoModoDoEditorDaConta = (usuarioId: string) => `treinos:${usuarioId}:modoDoEditorDaConta`;

/** Guardado no aparelho. `pendente.valor` nulo = "seguir o padrão da consultoria" (Restaurar padrão) ainda não enviado. */
export interface EstadoDoModoDaConta {
  pendente: { valor: ModoDoEditor | null } | null;
  /** Já houve uma troca com a conta (em qualquer direção): daí em diante, servidor nulo limpa o local em vez de subir o local. */
  sincronizado: boolean;
}

const NADA_GUARDADO: EstadoDoModoDaConta = { pendente: null, sincronizado: false };

/** O que estiver guardado (ou nada, ou ilegível) no formato do estado. */
export function lerEstadoDoModo(v: unknown): EstadoDoModoDaConta {
  if (!v || typeof v !== 'object') return NADA_GUARDADO;
  const o = v as { pendente?: { valor?: unknown } | null; sincronizado?: unknown };
  const valor = o.pendente && typeof o.pendente === 'object' ? o.pendente.valor : undefined;
  return {
    pendente: valor === null || ehModoDoEditor(valor) ? { valor } : null,
    sincronizado: o.sincronizado === true,
  };
}

/** 400 e 422: a API recusou o valor e outra tentativa não muda. Sem conexão, 5xx e 404 (API antiga) mantêm a pendência. */
export function recusaDefinitiva(erro: unknown): boolean {
  return erro instanceof ErroApi && !erro.semConexao && (erro.status === 400 || erro.status === 422);
}

export interface EfeitosDoModoDaConta {
  ler: () => Promise<unknown>;
  gravar: (estado: EstadoDoModoDaConta) => Promise<void>;
  enviar: (valor: ModoDoEditor | null) => Promise<unknown>;
  /** A cópia local (preferências já lidas do aparelho). */
  modoLocal: () => ModoDoEditor | null;
  /** Grava na cópia local SEM marcar pendência (no app: o armazém de preferências direto, não o `escolherPreferencia`). */
  aplicarLocal: (valor: ModoDoEditor | null) => void;
}

/** `sem` = nada pendente; `enviado` = a conta tem o local; `falhou` = segue pendente; `recusado` = 400/422, pendência descartada. */
export type ResultadoDoEnvio = 'sem' | 'enviado' | 'falhou' | 'recusado';

export interface ModoDoEditorDaConta {
  /** Escolha da pessoa (a cópia local já foi gravada por quem chamou): vira pendência e tenta enviar. */
  escolher: (valor: ModoDoEditor | null) => Promise<ResultadoDoEnvio>;
  /** Uma tentativa de enviar a pendência (boot, rede de volta). Um envio por vez; mudança durante o envio vai em seguida. */
  enviarPendente: () => Promise<ResultadoDoEnvio>;
  /**
   * Ao entrar e a cada boot, com o `modoDoEditor` do `GET /eu` (ausente = nulo). Com a API antiga a subida única falha e
   * vira pendência, que sai quando a API nova chegar.
   */
  sincronizar: (doServidor: unknown) => Promise<void>;
}

export function criarModoDoEditorDaConta(efeitos: EfeitosDoModoDaConta): ModoDoEditorDaConta {
  /** `undefined` = ainda não lido do aparelho. A escolha feita antes da leitura vence o que estava guardado. */
  let pendente: EstadoDoModoDaConta['pendente'] | undefined;
  let sincronizado = false;
  /** Sobe a cada escolha: o envio que termina com versão antiga não limpa a pendência nova. */
  let versao = 0;
  let leitura: Promise<void> | null = null;
  let emEnvio: Promise<ResultadoDoEnvio> | null = null;
  let fila: Promise<void> = Promise.resolve();

  const carregar = () =>
    (leitura ??= efeitos.ler().then(lerEstadoDoModo, () => NADA_GUARDADO).then((salvo) => {
      if (pendente === undefined) pendente = salvo.pendente;
      sincronizado ||= salvo.sincronizado;
    }));
  // Gravações em fila, cada uma com o estado do momento em que roda: a última a sair é a mais nova.
  const guardar = () => {
    fila = fila.then(carregar).then(() => efeitos.gravar({ pendente: pendente ?? null, sincronizado })).catch(() => undefined);
  };
  const marcarPendente = (valor: ModoDoEditor | null) => {
    versao += 1;
    pendente = { valor };
    guardar();
  };

  const enviarPendente = (): Promise<ResultadoDoEnvio> =>
    (emEnvio ??= (async () => {
      try {
        await carregar();
        let resultado: ResultadoDoEnvio = 'sem';
        while (pendente) {
          const { valor } = pendente;
          const minha = versao;
          try {
            await efeitos.enviar(valor);
            resultado = 'enviado';
          } catch (erro) {
            if (!recusaDefinitiva(erro)) return 'falhou';
            resultado = 'recusado';
          }
          if (minha !== versao) continue;
          pendente = null;
          if (resultado === 'enviado') sincronizado = true;
          guardar();
        }
        return resultado;
      } finally {
        emEnvio = null;
      }
    })());

  return {
    escolher: (valor) => {
      marcarPendente(valor);
      return enviarPendente();
    },
    enviarPendente,
    sincronizar: async (doServidor) => {
      const envio = await enviarPendente();
      // Enviado: o GET /eu foi lido antes do PUT e está velho. Falhou: o local segue valendo e o servidor é ignorado.
      if ((envio !== 'sem' && envio !== 'recusado') || pendente) return;
      // O `GET /eu` omite a chave nula: ausente = nulo. Texto desconhecido (API mais nova) é ignorado e fica o local.
      const servidor = doServidor === undefined || doServidor === null ? null : ehModoDoEditor(doServidor) ? doServidor : undefined;
      if (servidor === undefined) return;
      const local = efeitos.modoLocal();
      if (servidor === null && !sincronizado && local !== null) {
        // Subida única da escolha de antes da conta guardar o modo.
        marcarPendente(local);
        await enviarPendente();
        return;
      }
      if (local !== servidor) efeitos.aplicarLocal(servidor);
      if (!sincronizado) {
        sincronizado = true;
        guardar();
      }
    },
  };
}

/** Efeitos do app: AsyncStorage por usuário e o `PUT /eu/modo-do-editor`. A cópia local vem de quem monta (o tema). */
export function efeitosDoAparelho(
  usuarioId: string,
  local: Pick<EfeitosDoModoDaConta, 'modoLocal' | 'aplicarLocal'>,
): EfeitosDoModoDaConta {
  const chave = chaveDoModoDoEditorDaConta(usuarioId);
  return {
    ler: async () => {
      const texto = await AsyncStorage.getItem(chave);
      return texto === null ? null : JSON.parse(texto);
    },
    gravar: (estado) => AsyncStorage.setItem(chave, JSON.stringify(estado)),
    enviar: (modo) => comoDono(usuarioId, () => alterarModoDoEditorDaConta(modo)),
    ...local,
  };
}
