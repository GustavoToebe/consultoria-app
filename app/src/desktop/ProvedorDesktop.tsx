import { router, usePathname, type Href } from 'expo-router';
import {
  type ComponentType,
  lazy,
  type ReactNode,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { esvaziarDeposito } from '../offline/depositoDeRascunhos';
import {
  fecharBancoContaDesktop,
  obterResumoFilaDesktop,
  type ResumoFilaDesktop,
} from '../offline/repositorioDesktop';
import { ehDesktop } from '../plataforma/ambiente';
import { marcarPendencia } from '../plataforma/pendenciasDaJanela';
import {
  invocarComandoDesktop,
  ouvirEventoDesktop,
  type InfoAmbienteDesktop,
} from '../plataforma/ponteDesktop';
import { useTema } from '../tema/TemaProvider';
import { Botao } from '../ui/Botao';
import { Folha } from '../ui/Folha';
import { guardaAtiva } from '../ui/GuardaDeSaida';
import { Texto } from '../ui/Texto';
import { ehMacOS, useAtalhosGlobais, type MapaDeHandlersAtalho } from './atalhos';
import {
  ehPainelEmbutidoSplitView,
  registrarBarraCompletaDesktop,
} from './barraJanelaDesktop';
import type { EstadoSincronizacaoDesktop } from './BarraDeEstadoDesktop';
import { BarraSuperiorDesktop } from './BarraSuperiorDesktop';
import { BuscaNaTela } from './BuscaNaTela';
import { cacheImagensDesktop } from './cacheImagensDesktop';
import {
  abaAnterior,
  abrirDivisaoDesktop,
  abrirNovaAba,
  alternarFixarAba,
  alternarOrientacaoDivisao,
  aplicarHibernacaoInteligente,
  atualizarContextoDomDaAba,
  avancarNaAbaAtiva,
  capturarContextoDomAba,
  consumirHandoffDeAbaInicial,
  criarAba,
  criarEstadoAbasInicial,
  destacarAbaParaNovaJanela,
  duplicarAba,
  EVENTO_ABA_RECEBIDA,
  EVENTO_JANELA_VISIBILIDADE,
  fecharAba,
  fecharAbasADireita,
  fecharDivisaoDesktop,
  fecharOutrasAbas,
  marcarAbaSuja,
  navegarNaAbaAtiva,
  proximaAba,
  reabrirUltimaAbaFechada,
  registrarLatenciaTrocaAba,
  reordenarAbas,
  restaurarContextoDomAba,
  selecionarAba,
  selecionarAbaPorIndice,
  transferirAbaParaOutraJanela,
  trocarLadosDivisao,
  voltarNaAbaAtiva,
  type AbaDesktop,
  type EstadoAbasDesktop,
  type PayloadAbaRecebida,
  type SnapshotContextoDomAba,
} from './gerenciadorDeAbas';
import { abrirEmNovaJanela, fecharJanelaAtual } from './gerenciadorDeJanelas';
import { fecharEstaJanela, sairDoOvertraining } from './prepararJanela';
import { mudarModoDoRelogio } from './relogioDesktop';
import {
  contarPendenciasResumo,
  estaOnlineNavegador,
  sincronizarFilaDesktop,
  traduzirResumoParaEstadoBarra,
} from './sincronizadorDesktop';

import type { PainelConflitosSyncProps } from './PainelConflitosSync';
import type { PainelDeAtalhosProps } from './PainelDeAtalhos';
import type { TelaSobreEDiagnosticoProps } from './TelaSobreEDiagnostico';
import type { VisualizacaoDivididaDesktopProps } from './VisualizacaoDivididaDesktop';

type MapaLoadersTesteDesktop = Partial<{
  PainelConflitosSync: () => Promise<{ default: ComponentType<PainelConflitosSyncProps> }>;
  PainelDeAtalhos: () => Promise<{ default: ComponentType<PainelDeAtalhosProps> }>;
  TelaSobreEDiagnostico: () => Promise<{ default: ComponentType<TelaSobreEDiagnosticoProps> }>;
  VisualizacaoDivididaDesktop: () => Promise<{
    default: ComponentType<VisualizacaoDivididaDesktopProps>;
  }>;
}>;

function obterLoaderTesteDesktop<K extends keyof MapaLoadersTesteDesktop>(
  chave: K,
): MapaLoadersTesteDesktop[K] | undefined {
  return (globalThis as { __OVT_LAZY_LOADERS_TEST__?: MapaLoadersTesteDesktop })
    .__OVT_LAZY_LOADERS_TEST__?.[chave];
}

const PainelConflitosSyncLazy = lazy(() =>
  obterLoaderTesteDesktop('PainelConflitosSync')?.() ??
  import('./PainelConflitosSync').then((m) => ({ default: m.PainelConflitosSync })),
);
const PainelDeAtalhosLazy = lazy(() =>
  obterLoaderTesteDesktop('PainelDeAtalhos')?.() ??
  import('./PainelDeAtalhos').then((m) => ({ default: m.PainelDeAtalhos })),
);
const TelaSobreEDiagnosticoLazy = lazy(() =>
  obterLoaderTesteDesktop('TelaSobreEDiagnostico')?.() ??
  import('./TelaSobreEDiagnostico').then((m) => ({ default: m.TelaSobreEDiagnostico })),
);
const VisualizacaoDivididaDesktopLazy = lazy(() =>
  obterLoaderTesteDesktop('VisualizacaoDivididaDesktop')?.() ??
  import('./VisualizacaoDivididaDesktop').then((m) => ({
    default: m.VisualizacaoDivididaDesktop,
  })),
);

export const EVENTO_SYNC_ESTADO_DESKTOP = 'desktop://sync-estado';
export const EVENTO_VERIFICAR_ATUALIZACOES_DESKTOP = 'overtraining:verificar-atualizacoes';
export const EVENTO_ABRIR_DIAGNOSTICO_DESKTOP = 'overtraining:abrir-diagnostico';
export const CLASSE_SEGUNDO_PLANO_DESKTOP = 'ovt-em-segundo-plano';

export interface PayloadSyncEstadoDesktop {
  estado?: EstadoSincronizacaoDesktop;
  estadoSync?: EstadoSincronizacaoDesktop;
  estadoGeral?: EstadoSincronizacaoDesktop;
  pendencias?: number;
  pendentes?: number;
  sincronizando?: number;
  conflitos?: number;
  erros?: number;
}

type ModalDesktopAtivo = 'nenhum' | 'atalhos' | 'sobre' | 'conflitos';

const ESTADOS_SYNC_VALIDOS = new Set<EstadoSincronizacaoDesktop>([
  'sincronizado',
  'salvo_localmente',
  'sincronizando',
  'precisa_revisao',
]);

function ehEstadoSyncValido(valor: unknown): valor is EstadoSincronizacaoDesktop {
  return (
    typeof valor === 'string' &&
    ESTADOS_SYNC_VALIDOS.has(valor as EstadoSincronizacaoDesktop)
  );
}

function ehResumoFilaDesktop(valor: unknown): valor is ResumoFilaDesktop {
  if (typeof valor !== 'object' || valor === null) {
    return false;
  }
  const registro = valor as Record<string, unknown>;
  return (
    typeof registro.pendentes === 'number' &&
    typeof registro.sincronizando === 'number' &&
    typeof registro.conflitos === 'number' &&
    typeof registro.erros === 'number' &&
    ehEstadoSyncValido(registro.estadoGeral)
  );
}

function extrairAtualizacaoSync(
  payload: unknown,
  online: boolean,
): { estado: EstadoSincronizacaoDesktop; pendencias?: number } | null {
  if (ehResumoFilaDesktop(payload)) {
    return {
      estado: traduzirResumoParaEstadoBarra(payload, online),
      pendencias: contarPendenciasResumo(payload),
    };
  }
  if (ehEstadoSyncValido(payload)) {
    return {
      estado: !online && payload === 'sincronizado' ? 'salvo_localmente' : payload,
    };
  }
  if (typeof payload !== 'object' || payload === null) {
    return null;
  }
  const registro = payload as PayloadSyncEstadoDesktop;
  const candidato = registro.estado ?? registro.estadoSync ?? registro.estadoGeral;
  if (!ehEstadoSyncValido(candidato)) {
    return null;
  }
  const pendencias =
    typeof registro.pendencias === 'number' && Number.isFinite(registro.pendencias)
      ? Math.max(0, Math.floor(registro.pendencias))
      : undefined;
  const estado =
    !online && candidato === 'sincronizado'
      ? 'salvo_localmente'
      : pendencias !== undefined && pendencias > 0 && candidato === 'sincronizado'
        ? 'salvo_localmente'
        : candidato;
  return { estado, pendencias };
}

function tituloGenericoDaRota(caminho: string): string | undefined {
  if (caminho === '/treinador' || caminho === '/aluno') return 'inicio';
  if (caminho.startsWith('/treinador/alunos')) return 'alunos';
  if (caminho.startsWith('/treinador/agenda')) return 'agenda';
  if (caminho.startsWith('/treinador/biblioteca')) return 'biblioteca';
  if (caminho.startsWith('/treinador/planejamento')) return 'planejamento';
  if (caminho.startsWith('/treinador/financeiro')) return 'financeiro';
  if (
    caminho.startsWith('/treinador/treinos') ||
    caminho.startsWith('/aluno/treino') ||
    caminho.startsWith('/aluno/sessao')
  ) {
    return 'treino';
  }
  if (
    caminho.startsWith('/treinador/dietas') ||
    caminho.startsWith('/aluno/dieta') ||
    caminho.startsWith('/aluno/lista-de-compras')
  ) {
    return 'dieta';
  }
  if (
    caminho.startsWith('/treinador/mobilidade') ||
    caminho.startsWith('/aluno/mobilidade')
  ) {
    return 'mobilidade';
  }
  if (
    caminho.startsWith('/treinador/configuracoes') ||
    caminho.startsWith('/aluno/conta')
  ) {
    return 'configuracoes';
  }
  return undefined;
}

function estadoInicialDeConexao(): EstadoSincronizacaoDesktop {
  return 'salvo_localmente';
}

export type PapelDesktop = 'treinador' | 'aluno';

export interface ProvedorDesktopProps {
  children: ReactNode;
  /** Papel ativo na área autenticada. Padrão: `'treinador'`. */
  papel?: PapelDesktop;
}

function ProvedorDesktopAtivo({ children, papel = 'treinador' }: ProvedorDesktopProps) {
  const { cores } = useTema();
  const caminho = usePathname();
  const rotaPadrao = papel === 'aluno' ? '/aluno' : '/treinador';

  const [estadoAbas, setEstadoAbas] = useState<EstadoAbasDesktop>(() =>
    criarEstadoAbasInicial(caminho && caminho.startsWith(rotaPadrao) ? caminho : rotaPadrao),
  );
  const [abaConfirmarFechar, setAbaConfirmarFechar] = useState<AbaDesktop | null>(null);
  const [modalAtivo, setModalAtivo] = useState<ModalDesktopAtivo>('nenhum');
  const [gatilhoAtualizacao, setGatilhoAtualizacao] = useState(0);
  const [menuContexto, setMenuContexto] = useState<{ x: number; y: number; rota: string } | null>(
    null,
  );
  const [estadoSync, setEstadoSync] = useState<EstadoSincronizacaoDesktop>(
    estadoInicialDeConexao,
  );
  const [pendencias, setPendencias] = useState(0);
  const [ehHomologacao, setEhHomologacao] = useState(false);
  const [zoomFator, setZoomFator] = useState(1);
  /** Ctrl+F: 0 = fechada; cada atalho soma um, para o foco voltar ao campo. */
  const [buscaNaTela, setBuscaNaTela] = useState(0);
  const conteudoRef = useRef<View>(null);
  const [janelaVisivel, setJanelaVisivel] = useState(() =>
    typeof document !== 'undefined' && typeof document.hidden === 'boolean'
      ? !document.hidden
      : true,
  );

  const montadoRef = useRef(true);

  useLayoutEffect(() => registrarBarraCompletaDesktop(), []);
  const ignorarProximaRotaRef = useRef<string | null>(null);
  const estadoAbasRef = useRef(estadoAbas);
  useEffect(() => {
    estadoAbasRef.current = estadoAbas;
  }, [estadoAbas]);

  useEffect(() => {
    montadoRef.current = true;
    return () => {
      montadoRef.current = false;
    };
  }, []);

  // Modo econômico real em segundo plano / minimizado:
  // aplica classe CSS no <html> para pausar animações/transições e reduz cache LRU de imagens.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const aoMudarVisibilidadeDoc = () => {
      setJanelaVisivel(!document.hidden);
    };
    document.addEventListener?.('visibilitychange', aoMudarVisibilidadeDoc);
    return () => {
      document.removeEventListener?.('visibilitychange', aoMudarVisibilidadeDoc);
    };
  }, []);

  useEffect(() => {
    const classList =
      typeof document !== 'undefined' ? document.documentElement?.classList : undefined;
    if (!janelaVisivel) {
      classList?.add(CLASSE_SEGUNDO_PLANO_DESKTOP);
      cacheImagensDesktop.reduzirParaSegundoPlano();
    } else {
      classList?.remove(CLASSE_SEGUNDO_PLANO_DESKTOP);
    }
  }, [janelaVisivel]);

  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined') {
        document.documentElement?.classList?.remove(CLASSE_SEGUNDO_PLANO_DESKTOP);
      }
    };
  }, []);

  // Detecta ambiente (homologação/dev) para o badge discreto na barra superior.
  useEffect(() => {
    let ativo = true;
    void invocarComandoDesktop<InfoAmbienteDesktop>('obter_info_ambiente')
      .then((info) => {
        if (!ativo || !info) return;
        setEhHomologacao(info.ambiente !== 'producao' || Boolean(info.emDesenvolvimento));
      })
      .catch(() => undefined);
    return () => {
      ativo = false;
    };
  }, []);

  // Consome handoff de aba destacada ao iniciar uma nova janela.
  useEffect(() => {
    let ativo = true;
    void consumirHandoffDeAbaInicial().then((abaRestaurada) => {
      if (!ativo || !abaRestaurada) return;
      setEstadoAbas(criarEstadoAbasInicial(abaRestaurada.rota, abaRestaurada));
      ignorarProximaRotaRef.current = abaRestaurada.rota;
      router.push(abaRestaurada.rota as Href);
    });
    return () => {
      ativo = false;
    };
  }, []);

  // Sincroniza mudanças do router do Expo com a aba ativa.
  useEffect(() => {
    if (!caminho || !caminho.startsWith('/')) return;
    if (ignorarProximaRotaRef.current === caminho) {
      ignorarProximaRotaRef.current = null;
      return;
    }
    setEstadoAbas((atual) => aplicarHibernacaoInteligente(navegarNaAbaAtiva(atual, caminho)));
  }, [caminho]);

  // Escuta flag de alterações não salvas emitida pelos editores (`usePlanoEditor`).
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
    const aoAlteracoes = (ev: Event) => {
      const detalhe = (ev as CustomEvent<{ suja?: boolean }>).detail;
      if (typeof detalhe?.suja !== 'boolean') return;
      setEstadoAbas((atual) => marcarAbaSuja(atual, atual.abaAtivaId, detalhe.suja === true));
    };
    window.addEventListener('overtraining:aba-alteracoes', aoAlteracoes);
    return () => window.removeEventListener('overtraining:aba-alteracoes', aoAlteracoes);
  }, []);

  // Aba de trás com alteração não salva também segura a atualização (a da frente a `GuardaDeSaida` já conta).
  const algumaAbaSuja = estadoAbas.abas.some((a) => a.alteracoesNaoSalvas && a.id !== estadoAbas.abaAtivaId);
  useEffect(() => (algumaAbaSuja ? marcarPendencia() : undefined), [algumaAbaSuja]);

  const navegarParaAba = useCallback((rota: string) => {
    ignorarProximaRotaRef.current = rota;
    router.push(rota as Href);
  }, []);

  const agendarRestauracaoContexto = useCallback(
    (snapshot: SnapshotContextoDomAba | undefined, inicioMs: number) => {
      const finalizar = () => {
        if (snapshot) {
          restaurarContextoDomAba(snapshot);
        }
        const agora =
          typeof performance !== 'undefined' && typeof performance.now === 'function'
            ? performance.now()
            : Date.now();
        registrarLatenciaTrocaAba(agora - inicioMs);
      };
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(finalizar);
      } else {
        void Promise.resolve().then(finalizar);
      }
    },
    [],
  );

  // Trocar de aba desmonta a tela da frente: passa pela mesma pergunta das outras saídas.
  const sairDaTela = useCallback((acao: () => void) => {
    const saindo = estadoAbasRef.current.abaAtivaId;
    guardaAtiva().confirmar(() => {
      // O editor só avisa "limpo" ao desmontar, quando a ativa já é outra: sem isto a aba deixada segura a atualização.
      estadoAbasRef.current = marcarAbaSuja(estadoAbasRef.current, saindo, false);
      setEstadoAbas(estadoAbasRef.current);
      acao();
    });
  }, []);

  const aplicarTransicaoDeAba = useCallback(
    (transicao: (estadoComSnapshot: EstadoAbasDesktop) => EstadoAbasDesktop, ativaMuda?: boolean) => {
      const inicioMs =
        typeof performance !== 'undefined' && typeof performance.now === 'function'
          ? performance.now()
          : Date.now();
      // A aba que já está na frente não sai da tela: nem pergunta nem recarrega.
      const antes = estadoAbasRef.current;
      // Quem fecha abas já diz se a ativa muda: sondar ali liberaria os recursos delas antes da resposta.
      if (!(ativaMuda ?? transicao(antes).abaAtivaId !== antes.abaAtivaId)) return;
      sairDaTela(() => {
        const atual = estadoAbasRef.current;
        const snapshotAtual = capturarContextoDomAba();
        const comSnapshot = atualizarContextoDomDaAba(atual, atual.abaAtivaId, snapshotAtual);
        const proximo = aplicarHibernacaoInteligente(transicao(comSnapshot));
        setEstadoAbas(proximo);
        const ativa = proximo.abas.find((a) => a.id === proximo.abaAtivaId);
        if (ativa) {
          navegarParaAba(ativa.rota);
          agendarRestauracaoContexto(ativa.contextoDom, inicioMs);
        }
      });
    },
    [agendarRestauracaoContexto, navegarParaAba, sairDaTela],
  );

  const selecionarAbaEIr = useCallback(
    (id: string) => {
      if (!estadoAbasRef.current.abas.some((a) => a.id === id)) return;
      aplicarTransicaoDeAba((atual) => selecionarAba(atual, id));
    },
    [aplicarTransicaoDeAba],
  );

  // "Fechar outras" e "à direita": se a ativa muda, a tela da frente sai como em qualquer troca de aba.
  const fecharVariasAbas = useCallback(
    (transicao: (atual: EstadoAbasDesktop) => EstadoAbasDesktop, ativaMuda: boolean) => {
      if (ativaMuda) aplicarTransicaoDeAba(transicao, true);
      else setEstadoAbas(transicao);
    },
    [aplicarTransicaoDeAba],
  );

  const abrirNovaAbaComRota = useCallback(
    (rota: string, ativar = true) => {
      if (ativar) {
        aplicarTransicaoDeAba((atual) => abrirNovaAba(atual, rota, { ativar: true }));
        return;
      }
      setEstadoAbas((atual) =>
        aplicarHibernacaoInteligente(abrirNovaAba(atual, rota, { ativar: false })),
      );
    },
    [aplicarTransicaoDeAba],
  );

  const fecharAbaDefinitivamente = useCallback(
    (id: string) => {
      const anterior = estadoAbasRef.current;
      const proximo = aplicarHibernacaoInteligente(
        fecharAba(anterior, id, { rotaFallback: rotaPadrao }),
      );
      setEstadoAbas(proximo);
      const novaAtiva = proximo.abas.find((a) => a.id === proximo.abaAtivaId);
      if (novaAtiva && anterior.abaAtivaId === id) {
        navegarParaAba(novaAtiva.rota);
      }
    },
    [navegarParaAba, rotaPadrao],
  );

  const solicitarFecharAba = useCallback(
    (id: string) => {
      const alvo = estadoAbasRef.current.abas.find((a) => a.id === id);
      if (!alvo || alvo.fixada) return;
      if (alvo.alteracoesNaoSalvas) {
        setAbaConfirmarFechar(alvo);
        return;
      }
      if (id === estadoAbasRef.current.abaAtivaId) sairDaTela(() => fecharAbaDefinitivamente(id));
      else fecharAbaDefinitivamente(id);
    },
    [fecharAbaDefinitivamente, sairDaTela],
  );

  const destacarAba = useCallback(
    (aba: AbaDesktop, coords?: { x: number; y: number }) => {
      const destacar = () =>
        void destacarAbaParaNovaJanela(aba, coords)
          .then((res) => {
            if (res && estadoAbasRef.current.abas.length > 1) {
              fecharAbaDefinitivamente(aba.id);
            }
          })
          .catch(() => undefined);
      if (aba.id === estadoAbasRef.current.abaAtivaId) sairDaTela(destacar);
      else destacar();
    },
    [fecharAbaDefinitivamente, sairDaTela],
  );

  const transferirAba = useCallback(
    (janelaDestino: string, aba: AbaDesktop) => {
      const ultimaAba = estadoAbasRef.current.abas.length <= 1;
      const transferir = () =>
        void transferirAbaParaOutraJanela(janelaDestino, aba, undefined, ultimaAba)
          .then((ok) => {
            if (ok && !ultimaAba) {
              fecharAbaDefinitivamente(aba.id);
            }
          })
          .catch(() => undefined);
      if (aba.id === estadoAbasRef.current.abaAtivaId) sairDaTela(transferir);
      else transferir();
    },
    [fecharAbaDefinitivamente, sairDaTela],
  );

  const aplicarZoom = useCallback((delta: 'menos' | 'reset' | 'mais') => {
    setZoomFator((atual) => {
      const proximo =
        delta === 'reset'
          ? 1
          : delta === 'mais'
            ? Math.min(1.5, Math.round((atual + 0.1) * 10) / 10)
            : Math.max(0.7, Math.round((atual - 0.1) * 10) / 10);
      void invocarComandoDesktop<number>('janela_definir_zoom', { fator: proximo }).catch(
        () => undefined,
      );
      return proximo;
    });
  }, []);

  const alternarTelaCheia = useCallback(() => {
    void invocarComandoDesktop<boolean>('janela_alternar_tela_cheia').catch(() => undefined);
  }, []);

  const abrirModalAtalhos = useCallback(() => setModalAtivo('atalhos'), []);
  const abrirModalSobre = useCallback(() => {
    setGatilhoAtualizacao(0);
    setModalAtivo('sobre');
  }, []);
  const abrirModalConflitos = useCallback(() => setModalAtivo('conflitos'), []);
  const fecharModal = useCallback(() => {
    setGatilhoAtualizacao(0);
    setModalAtivo('nenhum');
  }, []);

  const aoAlterarComputadorCompartilhado = useCallback(async (ativo: boolean) => {
    // O relógio antes: passa para a memória (ou volta ao disco) com o foco e os alarmes em andamento. Falhando,
    // não segura a limpeza: a próxima abertura no modo compartilhado apaga o que ficou no disco.
    await mudarModoDoRelogio(ativo).catch(() => undefined);
    if (ativo) {
      // O rascunho do campeonato gravado antes de ligar o modo também sai do disco.
      await Promise.all([fecharBancoContaDesktop(true), esvaziarDeposito()]);
    }
  }, []);

  const aplicarResumoSync = useCallback((resumo: ResumoFilaDesktop) => {
    if (!montadoRef.current) return;
    const online = estaOnlineNavegador();
    setEstadoSync(traduzirResumoParaEstadoBarra(resumo, online));
    setPendencias(contarPendenciasResumo(resumo));
  }, []);

  const consultarESincronizarFila = useCallback(async () => {
    if (!janelaVisivel) return;
    try {
      const resumoInicial = await obterResumoFilaDesktop();
      aplicarResumoSync(resumoInicial);

      if (!estaOnlineNavegador()) {
        return;
      }

      if (resumoInicial.pendentes > 0 || resumoInicial.erros > 0) {
        const resumoFinal = await sincronizarFilaDesktop();
        if (resumoFinal) {
          aplicarResumoSync(resumoFinal);
        }
      }
    } catch {
      // Banco pode ainda não estar aberto; nunca forjar estado 'sincronizado'.
    }
  }, [aplicarResumoSync, janelaVisivel]);

  const abrirRotaAtualEmNovaJanela = useCallback(() => {
    const rota = caminho && caminho.startsWith(rotaPadrao) ? caminho : rotaPadrao;
    const titulo = tituloGenericoDaRota(rota);
    void abrirEmNovaJanela({
      rota,
      titulo,
      tipo: 'auxiliar',
    }).catch(() => undefined);
  }, [caminho, rotaPadrao]);

  const abrirBuscaGlobal = useCallback(() => {
    if (typeof document !== 'undefined') {
      const modificador = ehMacOS() ? { metaKey: true } : { ctrlKey: true };
      document.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'k', ...modificador, bubbles: true }),
      );
    }
  }, []);

  const navegar = useCallback(
    (rota: string) => {
      sairDaTela(() => router.push(rota as Href));
    },
    [sairDaTela],
  );

  const rotasAtalho = useMemo(
    () =>
      papel === 'aluno'
        ? {
            inicio: '/aluno',
            segundo: '/aluno/treino',
            terceiro: '/aluno/dieta',
            quarto: '/aluno/historico',
            quinto: '/aluno/conta',
          }
        : {
            inicio: '/treinador',
            segundo: '/treinador/alunos',
            terceiro: '/treinador/agenda',
            quarto: '/treinador/biblioteca',
            quinto: '/treinador/financeiro',
          },
    [papel],
  );

  const handlers = useMemo<MapaDeHandlersAtalho>(
    () => ({
      'guia-atalhos': () => {
        abrirModalAtalhos();
      },
      'buscar-na-tela': () => {
        setBuscaNaTela((n) => n + 1);
      },
      'imprimir-pdf': () => {
        if (typeof window !== 'undefined' && typeof window.print === 'function') {
          window.print();
          return true;
        }
        return false;
      },
      'nova-aba': () => {
        abrirNovaAbaComRota(rotaPadrao, true);
      },
      'reabrir-aba': () => {
        aplicarTransicaoDeAba((atual) => reabrirUltimaAbaFechada(atual));
      },
      'proxima-aba': () => {
        aplicarTransicaoDeAba((atual) => proximaAba(atual));
      },
      'aba-anterior': () => {
        aplicarTransicaoDeAba((atual) => abaAnterior(atual));
      },
      'aba-1': () => selecionarAbaEIr(selecionarAbaPorIndice(estadoAbasRef.current, 1).abaAtivaId),
      'aba-2': () => selecionarAbaEIr(selecionarAbaPorIndice(estadoAbasRef.current, 2).abaAtivaId),
      'aba-3': () => selecionarAbaEIr(selecionarAbaPorIndice(estadoAbasRef.current, 3).abaAtivaId),
      'aba-4': () => selecionarAbaEIr(selecionarAbaPorIndice(estadoAbasRef.current, 4).abaAtivaId),
      'aba-5': () => selecionarAbaEIr(selecionarAbaPorIndice(estadoAbasRef.current, 5).abaAtivaId),
      'aba-6': () => selecionarAbaEIr(selecionarAbaPorIndice(estadoAbasRef.current, 6).abaAtivaId),
      'aba-7': () => selecionarAbaEIr(selecionarAbaPorIndice(estadoAbasRef.current, 7).abaAtivaId),
      'aba-8': () => selecionarAbaEIr(selecionarAbaPorIndice(estadoAbasRef.current, 8).abaAtivaId),
      'aba-9': () => selecionarAbaEIr(selecionarAbaPorIndice(estadoAbasRef.current, 9).abaAtivaId),
      'nova-janela': () => {
        abrirRotaAtualEmNovaJanela();
      },
      'fechar-janela': () => {
        if (estadoAbasRef.current.abas.length > 1) {
          solicitarFecharAba(estadoAbasRef.current.abaAtivaId);
        } else {
          fecharEstaJanela(fecharJanelaAtual);
        }
      },
      'zoom-mais': () => aplicarZoom('mais'),
      'zoom-menos': () => aplicarZoom('menos'),
      'zoom-reset': () => aplicarZoom('reset'),
      'tela-cheia': () => alternarTelaCheia(),
      cancelar: () => {
        if (abaConfirmarFechar) {
          setAbaConfirmarFechar(null);
          return true;
        }
        // Os modais são `Folha`: fecham sozinhos no Esc, e só depois da confirmação que estiver por cima.
        if (menuContexto) {
          setMenuContexto(null);
          return true;
        }
        return false;
      },
      'ir-inicio': () => {
        navegar(rotasAtalho.inicio);
      },
      'ir-alunos': () => {
        navegar(rotasAtalho.segundo);
      },
      'ir-agenda': () => {
        navegar(rotasAtalho.terceiro);
      },
      'ir-biblioteca': () => {
        navegar(rotasAtalho.quarto);
      },
      'ir-financeiro': () => {
        navegar(rotasAtalho.quinto);
      },
    }),
    [
      abaConfirmarFechar,
      abrirModalAtalhos,
      abrirNovaAbaComRota,
      abrirRotaAtualEmNovaJanela,
      alternarTelaCheia,
      aplicarTransicaoDeAba,
      aplicarZoom,
      menuContexto,
      navegar,
      rotaPadrao,
      rotasAtalho,
      selecionarAbaEIr,
      solicitarFecharAba,
    ],
  );

  useAtalhosGlobais(handlers, true);

  useEffect(() => {
    void consultarESincronizarFila();
  }, [consultarESincronizarFila]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
      return undefined;
    }

    const aoFicarOffline = () => {
      setEstadoSync((atual) => (atual === 'precisa_revisao' ? 'precisa_revisao' : 'salvo_localmente'));
    };

    const aoFicarOnline = () => {
      // Nunca forjar 'sincronizado' ao recuperar rede: consultar a fila SQLite real e aguardar o servidor.
      void consultarESincronizarFila();
    };

    window.addEventListener('offline', aoFicarOffline);
    window.addEventListener('online', aoFicarOnline);

    return () => {
      window.removeEventListener('offline', aoFicarOffline);
      window.removeEventListener('online', aoFicarOnline);
    };
  }, [consultarESincronizarFila]);

  // Ouve eventos Tauri: sync, aba recebida de outra janela e visibilidade da janela na bandeja.
  useEffect(() => {
    let ativo = true;
    const canceladores: (() => void)[] = [];

    void ouvirEventoDesktop<
      ResumoFilaDesktop | PayloadSyncEstadoDesktop | EstadoSincronizacaoDesktop
    >(EVENTO_SYNC_ESTADO_DESKTOP, (payload) => {
      if (!ativo) return;
      const atualizado = extrairAtualizacaoSync(payload, estaOnlineNavegador());
      if (!atualizado) return;
      setEstadoSync(atualizado.estado);
      if (atualizado.pendencias !== undefined) {
        setPendencias(atualizado.pendencias);
      } else if (atualizado.estado === 'sincronizado') {
        setPendencias(0);
      }
    })
      .then((u) => {
        if (!ativo) u();
        else canceladores.push(u);
      })
      .catch(() => undefined);

    void ouvirEventoDesktop<PayloadAbaRecebida>(EVENTO_ABA_RECEBIDA, (payload) => {
      if (!ativo || !payload?.abaJson) return;
      try {
        const lida = JSON.parse(payload.abaJson) as Partial<AbaDesktop>;
        if (!lida?.rota) return;
        const nova = criarAba(lida.rota, lida);
        // Entra em segundo plano (a origem já a fechou) e só depois vem para a frente, com a pergunta de sempre.
        const antes = estadoAbasRef.current;
        const proximo = aplicarHibernacaoInteligente(
          abrirNovaAba(antes, nova.rota, {
            ativar: false,
            indice: payload.indiceDestino ?? undefined,
            titulo: nova.titulo,
          }),
        );
        const recebida = proximo.abas.find((a) => !antes.abas.some((b) => b.id === a.id));
        estadoAbasRef.current = proximo;
        setEstadoAbas(proximo);
        if (recebida) aplicarTransicaoDeAba((atual) => selecionarAba(atual, recebida.id));
      } catch {
        // Ignora payload malformado.
      }
    })
      .then((u) => {
        if (!ativo) u();
        else canceladores.push(u);
      })
      .catch(() => undefined);

    void ouvirEventoDesktop<{ visivel?: boolean } | boolean>(
      EVENTO_JANELA_VISIBILIDADE,
      (payload) => {
        if (!ativo) return;
        const visivel =
          typeof payload === 'boolean' ? payload : payload?.visivel !== false;
        setJanelaVisivel(visivel);
      },
    )
      .then((u) => {
        if (!ativo) u();
        else canceladores.push(u);
      })
      .catch(() => undefined);

    void ouvirEventoDesktop(EVENTO_VERIFICAR_ATUALIZACOES_DESKTOP, () => {
      if (!ativo) return;
      setGatilhoAtualizacao((n) => n + 1);
      setModalAtivo('sobre');
    })
      .then((u) => {
        if (!ativo) u();
        else canceladores.push(u);
      })
      .catch(() => undefined);

    void ouvirEventoDesktop(EVENTO_ABRIR_DIAGNOSTICO_DESKTOP, () => {
      if (!ativo) return;
      setGatilhoAtualizacao(0);
      setModalAtivo('sobre');
    })
      .then((u) => {
        if (!ativo) u();
        else canceladores.push(u);
      })
      .catch(() => undefined);

    return () => {
      ativo = false;
      for (const cancelar of canceladores) cancelar();
    };
  }, [aplicarTransicaoDeAba]);

  // Intercepta Ctrl/Cmd+Clique, botão do meio (abrem nova aba) e botão direito em links internos (<a href="/...">).
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;

    const extrairRotaInterna = (alvo: EventTarget | null): string | null => {
      if (!(alvo instanceof Element)) return null;
      const ancora = alvo.closest('a[href]');
      if (!ancora) return null;
      const href = ancora.getAttribute('href');
      if (!href || !href.startsWith('/') || href.startsWith('//')) return null;
      return href;
    };

    const aoClicar = (evento: MouseEvent) => {
      setMenuContexto(null);
      if (!(evento.ctrlKey || evento.metaKey) || evento.button !== 0) return;
      const rota = extrairRotaInterna(evento.target);
      if (!rota) return;
      evento.preventDefault();
      evento.stopPropagation();
      abrirNovaAbaComRota(rota, true);
    };

    const aoCliqueAuxiliar = (evento: MouseEvent) => {
      if (evento.button !== 1) return;
      const rota = extrairRotaInterna(evento.target);
      if (!rota) return;
      evento.preventDefault();
      evento.stopPropagation();
      abrirNovaAbaComRota(rota, false);
    };

    const aoMenuContexto = (evento: MouseEvent) => {
      const rota = extrairRotaInterna(evento.target);
      if (!rota) {
        setMenuContexto(null);
        return;
      }
      evento.preventDefault();
      evento.stopPropagation();
      const maxX = typeof window !== 'undefined' ? Math.max(8, window.innerWidth - 230) : evento.clientX;
      const maxY = typeof window !== 'undefined' ? Math.max(8, window.innerHeight - 170) : evento.clientY;
      setMenuContexto({
        x: Math.min(evento.clientX, maxX),
        y: Math.min(evento.clientY, maxY),
        rota,
      });
    };

    const aoTecla = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') setMenuContexto(null);
    };

    document.addEventListener('click', aoClicar, true);
    document.addEventListener('auxclick', aoCliqueAuxiliar, true);
    document.addEventListener('contextmenu', aoMenuContexto, true);
    document.addEventListener('keydown', aoTecla, true);
    return () => {
      document.removeEventListener('click', aoClicar, true);
      document.removeEventListener('auxclick', aoCliqueAuxiliar, true);
      document.removeEventListener('contextmenu', aoMenuContexto, true);
      document.removeEventListener('keydown', aoTecla, true);
    };
  }, [abrirNovaAbaComRota]);

  const abaAtiva =
    estadoAbas.abas.find((a) => a.id === estadoAbas.abaAtivaId) ?? estadoAbas.abas[0];
  const podeVoltar = Boolean(abaAtiva && abaAtiva.indiceHistorico > 0);
  const podeAvancar = Boolean(
    abaAtiva && abaAtiva.indiceHistorico < abaAtiva.historico.length - 1,
  );

  return (
    <View style={estilos.container} testID="provedor-desktop">
      <BarraSuperiorDesktop
        abas={estadoAbas.abas}
        abaAtivaId={estadoAbas.abaAtivaId}
        podeVoltar={podeVoltar}
        podeAvancar={podeAvancar}
        estadoSync={estadoSync}
        pendencias={pendencias}
        divisaoAtiva={estadoAbas.divisao.ativa}
        ehHomologacao={ehHomologacao}
        zoomPercentual={Math.round(zoomFator * 100)}
        aoSelecionarAba={selecionarAbaEIr}
        aoAbrirNovaAba={() => abrirNovaAbaComRota(rotaPadrao, true)}
        aoFecharAba={solicitarFecharAba}
        aoDuplicarAba={(id) =>
          sairDaTela(() => {
            const proximo = aplicarHibernacaoInteligente(duplicarAba(estadoAbasRef.current, id));
            setEstadoAbas(proximo);
            const ativa = proximo.abas.find((a) => a.id === proximo.abaAtivaId);
            if (ativa) navegarParaAba(ativa.rota);
          })
        }
        aoAlternarFixarAba={(id) =>
          setEstadoAbas((atual) => alternarFixarAba(atual, id))
        }
        aoAbrirAbaLadoALado={(aba) =>
          setEstadoAbas((atual) => abrirDivisaoDesktop(atual, aba.rota))
        }
        aoDestacarAba={destacarAba}
        aoTransferirAba={transferirAba}
        aoFecharOutrasAbas={(id) => {
          const { abas, abaAtivaId } = estadoAbasRef.current;
          fecharVariasAbas(
            (atual) => fecharOutrasAbas(atual, id),
            id !== abaAtivaId && abas.some((a) => a.id !== id && !a.fixada),
          );
        }}
        aoFecharAbasADireita={(id) => {
          const { abas, abaAtivaId } = estadoAbasRef.current;
          const ativa = abas.findIndex((a) => a.id === abaAtivaId);
          fecharVariasAbas(
            (atual) => fecharAbasADireita(atual, id),
            ativa > abas.findIndex((a) => a.id === id) && !abas[ativa].fixada,
          );
        }}
        aoReordenarAbas={(origem, destino) =>
          setEstadoAbas((atual) => reordenarAbas(atual, origem, destino))
        }
        aoVoltar={() =>
          sairDaTela(() => {
            const proximo = voltarNaAbaAtiva(estadoAbasRef.current);
            setEstadoAbas(proximo);
            const ativa = proximo.abas.find((a) => a.id === proximo.abaAtivaId);
            if (ativa) navegarParaAba(ativa.rota);
          })
        }
        aoAvancar={() =>
          sairDaTela(() => {
            const proximo = avancarNaAbaAtiva(estadoAbasRef.current);
            setEstadoAbas(proximo);
            const ativa = proximo.abas.find((a) => a.id === proximo.abaAtivaId);
            if (ativa) navegarParaAba(ativa.rota);
          })
        }
        aoAbrirConflitos={abrirModalConflitos}
        aoAlternarDivisao={() =>
          setEstadoAbas((atual) =>
            atual.divisao.ativa
              ? fecharDivisaoDesktop(atual)
              : abrirDivisaoDesktop(
                  atual,
                  atual.abas.find((a) => a.id !== atual.abaAtivaId)?.rota ?? rotaPadrao,
                ),
          )
        }
        aoAbrirBuscaGlobal={abrirBuscaGlobal}
        aoAbrirNovaJanela={abrirRotaAtualEmNovaJanela}
        aoAbrirAtalhos={abrirModalAtalhos}
        aoMudarZoom={aplicarZoom}
        aoAlternarTelaCheia={alternarTelaCheia}
        aoAbrirSobre={abrirModalSobre}
        aoSair={sairDoOvertraining}
        aoFecharJanela={() => fecharEstaJanela(() => invocarComandoDesktop<void>('janela_fechar'))}
      />

      <View ref={conteudoRef} style={estilos.conteudo}>
        {buscaNaTela ? <BuscaNaTela raiz={conteudoRef} gatilho={buscaNaTela} aoFechar={() => setBuscaNaTela(0)} /> : null}
        {estadoAbas.divisao.ativa ? (
          <Suspense fallback={<>{children}</>}>
            <VisualizacaoDivididaDesktopLazy
              divisao={estadoAbas.divisao}
              abas={estadoAbas.abas}
              principal={children}
              papel={papel}
              aoSelecionarRotaSecundaria={(rota) =>
                setEstadoAbas((atual) => abrirDivisaoDesktop(atual, rota))
              }
              aoAlternarOrientacao={() =>
                setEstadoAbas((atual) => alternarOrientacaoDivisao(atual))
              }
              aoTrocarLados={() =>
                sairDaTela(() => {
                  const proximo = trocarLadosDivisao(estadoAbasRef.current);
                  setEstadoAbas(proximo);
                  const ativa = proximo.abas.find((a) => a.id === proximo.abaAtivaId);
                  if (ativa) navegarParaAba(ativa.rota);
                })
              }
              aoAlternarMaximizado={(alvo) =>
                setEstadoAbas((atual) => ({
                  ...atual,
                  divisao: { ...atual.divisao, maximizado: alvo },
                }))
              }
              aoDestacarSecundario={(rota) => {
                void abrirEmNovaJanela({
                  rota,
                  titulo: tituloGenericoDaRota(rota),
                  tipo: 'auxiliar',
                }).catch(() => undefined);
                setEstadoAbas((atual) => fecharDivisaoDesktop(atual));
              }}
              aoFecharDivisao={() =>
                setEstadoAbas((atual) => fecharDivisaoDesktop(atual))
              }
            />
          </Suspense>
        ) : (
          children
        )}
      </View>

      {menuContexto ? (
        <View
          style={[
            estilos.menuContexto,
            {
              left: menuContexto.x,
              top: menuContexto.y,
              backgroundColor: cores.superficie,
              borderColor: cores.borda,
            },
          ]}
          testID="menu-contexto-link-desktop"
        >
          <Pressable
            accessibilityRole="menuitem"
            onPress={() => {
              const rota = menuContexto.rota;
              setMenuContexto(null);
              abrirNovaAbaComRota(rota, true);
            }}
            style={({ pressed }) => [
              estilos.itemMenuContexto,
              pressed && { backgroundColor: cores.fundo },
            ]}
          >
            <Texto style={{ fontSize: 13, fontWeight: '500' }}>
              Abrir em nova aba
            </Texto>
          </Pressable>
          <Pressable
            accessibilityRole="menuitem"
            onPress={() => {
              const rota = menuContexto.rota;
              setMenuContexto(null);
              setEstadoAbas((atual) => abrirDivisaoDesktop(atual, rota));
            }}
            style={({ pressed }) => [
              estilos.itemMenuContexto,
              pressed && { backgroundColor: cores.fundo },
            ]}
          >
            <Texto style={{ fontSize: 13, fontWeight: '500' }}>
              Abrir lado a lado
            </Texto>
          </Pressable>
          <Pressable
            accessibilityRole="menuitem"
            onPress={() => {
              const rota = menuContexto.rota;
              setMenuContexto(null);
              void abrirEmNovaJanela({
                rota,
                titulo: tituloGenericoDaRota(rota),
                tipo: 'auxiliar',
              }).catch(() => undefined);
            }}
            style={({ pressed }) => [
              estilos.itemMenuContexto,
              pressed && { backgroundColor: cores.fundo },
            ]}
          >
            <Texto style={{ fontSize: 13, fontWeight: '500' }}>
              Abrir em nova janela
            </Texto>
          </Pressable>
          <Pressable
            accessibilityRole="menuitem"
            onPress={() => {
              const rota = menuContexto.rota;
              setMenuContexto(null);
              void abrirEmNovaJanela({
                rota,
                titulo: tituloGenericoDaRota(rota),
                tipo: 'leitura',
              }).catch(() => undefined);
            }}
            style={({ pressed }) => [
              estilos.itemMenuContexto,
              pressed && { backgroundColor: cores.fundo },
            ]}
          >
            <Texto style={{ fontSize: 13, fontWeight: '500' }}>
              Abrir em somente leitura
            </Texto>
          </Pressable>
        </View>
      ) : null}

      <Folha
        visivel={abaConfirmarFechar !== null}
        titulo="Fechar aba com alterações não salvas?"
        aoFechar={() => setAbaConfirmarFechar(null)}
      >
        <View style={estilos.confirmacaoAba}>
          <Texto variante="corpo">
            {abaConfirmarFechar
              ? `A aba "${abaConfirmarFechar.titulo}" possui alterações que ainda não foram salvas. Deseja fechar mesmo assim?`
              : ''}
          </Texto>
          <View style={estilos.botoesConfirmacao}>
            <Botao
              rotulo="Continuar editando"
              tipo="secundario"
              aoTocar={() => setAbaConfirmarFechar(null)}
            />
            <Botao
              rotulo="Fechar sem salvar"
              tipo="perigo"
              aoTocar={() => {
                const id = abaConfirmarFechar?.id;
                setAbaConfirmarFechar(null);
                if (!id) return;
                // Na aba da frente vale o mesmo que o "Sair sem salvar" da pergunta de saída.
                if (id === estadoAbasRef.current.abaAtivaId) {
                  for (const p of guardaAtiva().pendentes()) if (!p.sobre.item) p.descartar?.();
                }
                fecharAbaDefinitivamente(id);
              }}
            />
          </View>
        </View>
      </Folha>

      {modalAtivo === 'conflitos' ? (
        <Suspense fallback={null}>
          <PainelConflitosSyncLazy
            visivel
            aoFechar={fecharModal}
            aoAtualizarResumo={aplicarResumoSync}
          />
        </Suspense>
      ) : null}

      {modalAtivo === 'atalhos' ? (
        <Suspense fallback={null}>
          <PainelDeAtalhosLazy visivel aoFechar={fecharModal} />
        </Suspense>
      ) : null}

      {modalAtivo === 'sobre' ? (
        <Suspense fallback={null}>
          <TelaSobreEDiagnosticoLazy
            visivel
            aoFechar={fecharModal}
            estadoSync={estadoSync}
            verificarAtualizacaoGatilho={gatilhoAtualizacao}
            aoAlterarComputadorCompartilhado={aoAlterarComputadorCompartilhado}
          />
        </Suspense>
      ) : null}
    </View>
  );
}

/**
 * Provedor leve da casca desktop (treinador e aluno).
 * Fora do Overtraining Desktop (`!ehDesktop()`) ou dentro de um painel secundário (`?ovt_painel=1`),
 * retorna apenas `{children}` sem hooks, ouvintes ou nós extras.
 */
export function ProvedorDesktop({ children, papel = 'treinador' }: ProvedorDesktopProps) {
  if (!ehDesktop() || ehPainelEmbutidoSplitView()) {
    return <>{children}</>;
  }
  return <ProvedorDesktopAtivo papel={papel}>{children}</ProvedorDesktopAtivo>;
}

const estilos = StyleSheet.create({
  container: {
    flex: 1,
    minHeight: 0,
  },
  conteudo: {
    flex: 1,
    minHeight: 0,
  },
  menuContexto: {
    position: 'absolute',
    minWidth: 210,
    borderRadius: 10,
    borderWidth: 1,
    paddingVertical: 4,
    zIndex: 9999,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 14,
    elevation: 10,
  },
  itemMenuContexto: {
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  confirmacaoAba: {
    gap: 16,
  },
  botoesConfirmacao: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
});
