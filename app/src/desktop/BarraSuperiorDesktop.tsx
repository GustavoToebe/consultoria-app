import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarDays,
  ChartColumn,
  CheckCircle2,
  CircleHelp,
  ClipboardCheck,
  CloudOff,
  Columns2,
  ContactRound,
  Dumbbell,
  Ellipsis,
  FileSignature,
  House,
  Inbox,
  MessagesSquare,
  ListChecks,
  Minus,
  NotebookTabs,
  Pin,
  Plus,
  RefreshCw,
  Salad,
  Settings,
  Square,
  Store,
  Timer,
  UserRound,
  UsersRound,
  Wallet,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { invocarComandoDesktop } from '../plataforma/ponteDesktop';
import { useTema } from '../tema/TemaProvider';
import { fontes } from '../tema/tokens';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';
import type { EstadoSincronizacaoDesktop } from './BarraDeEstadoDesktop';
import {
  listarAlvosEncaixeJanelas,
  type AbaDesktop,
  type IconeAbaDesktop,
} from './gerenciadorDeAbas';
import { SetaAtualizacaoDesktop } from './SetaAtualizacaoDesktop';

export interface BarraSuperiorDesktopProps {
  abas: readonly AbaDesktop[];
  abaAtivaId: string;
  podeVoltar: boolean;
  podeAvancar: boolean;
  estadoSync: EstadoSincronizacaoDesktop;
  pendencias: number;
  divisaoAtiva: boolean;
  ehHomologacao?: boolean;
  zoomPercentual: number;
  aoSelecionarAba: (id: string) => void;
  aoAbrirNovaAba: () => void;
  aoFecharAba: (id: string) => void;
  aoDuplicarAba: (id: string) => void;
  aoAlternarFixarAba: (id: string) => void;
  aoAbrirAbaLadoALado: (aba: AbaDesktop) => void;
  aoDestacarAba: (aba: AbaDesktop, coords?: { x: number; y: number }) => void;
  aoTransferirAba: (janelaDestino: string, aba: AbaDesktop) => void;
  aoFecharOutrasAbas: (id: string) => void;
  aoFecharAbasADireita: (id: string) => void;
  aoReordenarAbas: (origem: number, destino: number) => void;
  aoVoltar: () => void;
  aoAvancar: () => void;
  aoAbrirConflitos: () => void;
  aoAlternarDivisao: () => void;
  aoAbrirBuscaGlobal: () => void;
  aoAbrirNovaJanela: () => void;
  aoAbrirAtalhos: () => void;
  aoMudarZoom: (delta: 'menos' | 'reset' | 'mais') => void;
  aoAlternarTelaCheia: () => void;
  aoAbrirSobre: () => void;
  aoSair: () => void;
  /** O X da janela: quem sabe se há algo por salvar é o provedor. */
  aoFecharJanela: () => void;
}

const ICONES_ABA: Record<IconeAbaDesktop, LucideIcon> = {
  inicio: House,
  alunos: ContactRound,
  ficha: UserRound,
  agenda: CalendarDays,
  tarefas: ListChecks,
  foco: Timer,
  treino: Dumbbell,
  dieta: Salad,
  mobilidade: Activity,
  biblioteca: BookOpen,
  planejamento: NotebookTabs,
  financeiro: Wallet,
  comunidade: UsersRound,
  contratos: FileSignature,
  numeros: ChartColumn,
  atualizacoes: ClipboardCheck,
  interessados: Inbox,
  mensagens: MessagesSquare,
  vitrine: Store,
  automacoes: Zap,
  configuracoes: Settings,
  conta: UserRound,
  ajuda: CircleHelp,
};

const LIMIAR_DESTACAR_Y = 44;

interface MenuContextoAba {
  x: number;
  y: number;
  aba: AbaDesktop;
}

interface EstadoArrasteVisual {
  aba: AbaDesktop;
  indiceOrigem: number;
  indiceDestino: number;
  dx: number;
  dy: number;
  clientX: number;
  clientY: number;
  modo: 'reordenar' | 'destacar' | 'encaixar';
}

function rotuloSync(estado: EstadoSincronizacaoDesktop, pendencias: number): string {
  if (estado === 'sincronizando') return 'Sincronizando';
  if (estado === 'precisa_revisao') return pendencias > 0 ? `Revisão (${pendencias})` : 'Revisão';
  if (estado === 'salvo_localmente') return pendencias > 0 ? `Salvo (${pendencias})` : 'Salvo local';
  return 'Sincronizado';
}

export function BarraSuperiorDesktop({
  abas,
  abaAtivaId,
  podeVoltar,
  podeAvancar,
  estadoSync,
  pendencias,
  divisaoAtiva,
  ehHomologacao = false,
  zoomPercentual,
  aoSelecionarAba,
  aoAbrirNovaAba,
  aoFecharAba,
  aoDuplicarAba,
  aoAlternarFixarAba,
  aoAbrirAbaLadoALado,
  aoDestacarAba,
  aoTransferirAba,
  aoFecharOutrasAbas,
  aoFecharAbasADireita,
  aoReordenarAbas,
  aoVoltar,
  aoAvancar,
  aoAbrirConflitos,
  aoAlternarDivisao,
  aoAbrirBuscaGlobal,
  aoAbrirNovaJanela,
  aoAbrirAtalhos,
  aoMudarZoom,
  aoAlternarTelaCheia,
  aoAbrirSobre,
  aoSair,
  aoFecharJanela,
}: BarraSuperiorDesktopProps) {
  const { cores } = useTema();
  const [menuAba, setMenuAba] = useState<MenuContextoAba | null>(null);
  const [menuPrincipalAberto, setMenuPrincipalAberto] = useState(false);
  const [hoverFecharJanela, setHoverFecharJanela] = useState(false);
  const [arrasteVisual, setArrasteVisual] = useState<EstadoArrasteVisual | null>(null);
  const arrasteRef = useRef<{
    aba: AbaDesktop;
    indiceOrigem: number;
    inicioX: number;
    inicioY: number;
    ativo: boolean;
    cancelado: boolean;
  } | null>(null);
  const limparArrasteRef = useRef<(() => void) | null>(null);

  useEffect(() => () => limparArrasteRef.current?.(), []);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    if (!menuAba && !menuPrincipalAberto) return;

    const fecharMenus = () => {
      setMenuAba(null);
      setMenuPrincipalAberto(false);
    };
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') fecharMenus();
    };
    document.addEventListener('click', fecharMenus);
    document.addEventListener('keydown', aoTeclar);
    return () => {
      document.removeEventListener('click', fecharMenus);
      document.removeEventListener('keydown', aoTeclar);
    };
  }, [menuAba, menuPrincipalAberto]);

  const iniciarArrasteAba = useCallback(
    (
      aba: AbaDesktop,
      indice: number,
      e: {
        clientX?: number;
        clientY?: number;
        button?: number;
        pointerId?: number;
        currentTarget?: { setPointerCapture?: (id: number) => void; releasePointerCapture?: (id: number) => void };
        preventDefault?: () => void;
      },
    ) => {
      if (Platform.OS !== 'web' || typeof window === 'undefined') return;
      if (e.button !== undefined && e.button !== 0) return;

      limparArrasteRef.current?.();

      const alvoCaptura = e.currentTarget;
      const pointerId = e.pointerId;
      let capturouPonteiro = false;

      arrasteRef.current = {
        aba,
        indiceOrigem: indice,
        inicioX: e.clientX ?? 0,
        inicioY: e.clientY ?? 0,
        ativo: false,
        cancelado: false,
      };

      let alvosCache: Awaited<ReturnType<typeof listarAlvosEncaixeJanelas>> = [];
      void listarAlvosEncaixeJanelas()
        .then((lista) => {
          alvosCache = lista;
        })
        .catch(() => undefined);

      const userSelectAnterior =
        typeof document !== 'undefined' ? document.body.style.userSelect : '';
      const cursorAnterior =
        typeof document !== 'undefined' ? document.body.style.cursor : '';

      const restaurarSelecao = () => {
        if (capturouPonteiro && typeof pointerId === 'number') {
          capturouPonteiro = false;
          try {
            alvoCaptura?.releasePointerCapture?.(pointerId);
          } catch {
            // Ignora se já liberado.
          }
        }
        if (typeof document !== 'undefined') {
          document.body.style.userSelect = userSelectAnterior;
          document.body.style.cursor = cursorAnterior;
        }
      };

      const acharJanelaAlvo = (screenX: number, screenY: number) =>
        alvosCache.find(
          (alvo) =>
            screenX >= alvo.x &&
            screenX <= alvo.x + alvo.largura &&
            screenY >= alvo.y &&
            screenY <= alvo.y + alvo.altura,
        );

      const cancelarArraste = () => {
        if (!arrasteRef.current) return;
        arrasteRef.current.cancelado = true;
        limparOuvintes();
        arrasteRef.current = null;
        limparArrasteRef.current = null;
        setArrasteVisual(null);
        restaurarSelecao();
      };

      const aoTeclar = (ev: KeyboardEvent) => {
        if (ev.key === 'Escape') {
          cancelarArraste();
        }
      };

      const aoMover = (ev: PointerEvent) => {
        const estado = arrasteRef.current;
        if (!estado || estado.cancelado) return;
        // Se o botão esquerdo já foi solto fora da janela, conclui imediatamente.
        if (estado.ativo && ev.buttons === 0) {
          void aoSoltar(ev);
          return;
        }
        const dx = ev.clientX - estado.inicioX;
        const dy = ev.clientY - estado.inicioY;
        if (!estado.ativo && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) {
          estado.ativo = true;
          if (typeof pointerId === 'number' && typeof alvoCaptura?.setPointerCapture === 'function') {
            try {
              alvoCaptura.setPointerCapture(pointerId);
              capturouPonteiro = true;
            } catch {
              // Alguns ambientes sintéticos (testes) não implementam pointer capture.
            }
          }
          if (typeof document !== 'undefined') {
            document.body.style.userSelect = 'none';
            document.body.style.cursor = 'grabbing';
          }
          window.getSelection?.()?.removeAllRanges();
        }
        if (!estado.ativo) return;

        ev.preventDefault();
        window.getSelection?.()?.removeAllRanges();

        const passos = Math.round(dx / 140);
        const indiceDestino = Math.max(0, Math.min(abas.length - 1, estado.indiceOrigem + passos));
        const foraDaBarra = Math.abs(dy) > LIMIAR_DESTACAR_Y;
        const sobreOutraJanela = foraDaBarra && !!acharJanelaAlvo(Math.round(ev.screenX), Math.round(ev.screenY));
        const modo: EstadoArrasteVisual['modo'] = !foraDaBarra
          ? 'reordenar'
          : sobreOutraJanela
            ? 'encaixar'
            : 'destacar';

        setArrasteVisual({
          aba: estado.aba,
          indiceOrigem: estado.indiceOrigem,
          indiceDestino,
          dx,
          dy,
          clientX: ev.clientX,
          clientY: ev.clientY,
          modo,
        });
      };

      const limparOuvintes = () => {
        window.removeEventListener('pointermove', aoMover);
        window.removeEventListener('pointerup', aoSoltar);
        window.removeEventListener('pointercancel', aoSoltar);
        window.removeEventListener('blur', cancelarArraste);
        window.removeEventListener('keydown', aoTeclar, true);
      };

      const aoSoltar = async (ev: PointerEvent) => {
        limparOuvintes();
        restaurarSelecao();
        limparArrasteRef.current = null;

        const estado = arrasteRef.current;
        arrasteRef.current = null;
        setArrasteVisual(null);

        if (!estado || !estado.ativo || estado.cancelado) return;

        const deltaX = ev.clientX - estado.inicioX;
        const deltaY = ev.clientY - estado.inicioY;

        if (Math.abs(deltaY) > LIMIAR_DESTACAR_Y) {
          const telaX = Math.round(ev.screenX);
          const telaY = Math.round(ev.screenY);
          const alvos = alvosCache.length > 0 ? alvosCache : await listarAlvosEncaixeJanelas();
          const janelaAlvo = alvos.find(
            (alvo) =>
              telaX >= alvo.x &&
              telaX <= alvo.x + alvo.largura &&
              telaY >= alvo.y &&
              telaY <= alvo.y + alvo.altura,
          );
          if (janelaAlvo) {
            aoTransferirAba(janelaAlvo.label, estado.aba);
          } else {
            aoDestacarAba(estado.aba, { x: telaX, y: telaY });
          }
          return;
        }

        const passos = Math.round(deltaX / 140);
        if (passos !== 0) {
          const destino = Math.max(0, Math.min(abas.length - 1, estado.indiceOrigem + passos));
          if (destino !== estado.indiceOrigem) {
            aoReordenarAbas(estado.indiceOrigem, destino);
          }
        }
      };

      limparArrasteRef.current = () => {
        limparOuvintes();
        restaurarSelecao();
        arrasteRef.current = null;
        limparArrasteRef.current = null;
      };

      window.addEventListener('pointermove', aoMover);
      window.addEventListener('pointerup', aoSoltar);
      window.addEventListener('pointercancel', aoSoltar);
      window.addEventListener('blur', cancelarArraste);
      window.addEventListener('keydown', aoTeclar, true);
    },
    [abas.length, aoDestacarAba, aoReordenarAbas, aoTransferirAba],
  );

  const iniciarArrasteJanela = useCallback((e: { button?: number; detail?: number }) => {
    if (e.button !== undefined && e.button !== 0) return;
    if (e.detail === 2) {
      void invocarComandoDesktop<boolean>('janela_alternar_maximizar').catch(() => undefined);
      return;
    }
    void invocarComandoDesktop<void>('janela_iniciar_arraste').catch(() => undefined);
  }, []);

  const corSync =
    estadoSync === 'precisa_revisao'
      ? cores.perigo
      : estadoSync === 'salvo_localmente'
        ? cores.atencao
        : estadoSync === 'sincronizando'
          ? cores.acao
          : cores.sucesso;

  const IconeSync =
    estadoSync === 'precisa_revisao'
      ? AlertTriangle
      : estadoSync === 'salvo_localmente'
        ? CloudOff
        : estadoSync === 'sincronizando'
          ? RefreshCw
          : CheckCircle2;

  const propsArrasteLivre: Record<string, unknown> =
    Platform.OS === 'web'
      ? {
          onMouseDown: iniciarArrasteJanela,
          style: [estilos.areaArrasteLivre, { userSelect: 'none' }],
        }
      : { style: estilos.areaArrasteLivre };

  return (
    <View
      testID="barra-superior-desktop"
      style={[
        estilos.barra,
        {
          backgroundColor: cores.superficie2,
          borderBottomColor: cores.divisor,
        },
      ]}
    >
      {/* Esquerda: marca + badge homolog + voltar/avançar */}
      <View style={estilos.esquerda}>
        <View style={estilos.marca} {...(Platform.OS === 'web' ? ({ onMouseDown: iniciarArrasteJanela } as Record<string, unknown>) : {})}>
          <View style={[estilos.pontoMarca, { backgroundColor: cores.acao }]} />
          <Texto variante="pequeno" style={[estilos.textoMarca, { color: cores.texto }]}>
            Overtraining
          </Texto>
          {ehHomologacao ? (
            <View style={[estilos.badgeHomolog, { backgroundColor: cores.atencaoSuave, borderColor: cores.atencao }]}>
              <Texto style={[estilos.textoHomolog, { color: cores.atencao }]}>HOMOLOG</Texto>
            </View>
          ) : null}
        </View>

        <View style={estilos.controlesHistorico}>
          <Pressable
            testID="barra-voltar"
            accessibilityRole="button"
            accessibilityLabel="Voltar na aba"
            disabled={!podeVoltar}
            onPress={aoVoltar}
            style={(estado) => [
              estilos.botaoNav,
              !podeVoltar && estilos.desabilitado,
              podeVoltar && sobre(estado) && { backgroundColor: cores.sobre },
            ]}
          >
            <ArrowLeft size={14} color={cores.texto} strokeWidth={1.9} />
          </Pressable>
          <Pressable
            testID="barra-avancar"
            accessibilityRole="button"
            accessibilityLabel="Avançar na aba"
            disabled={!podeAvancar}
            onPress={aoAvancar}
            style={(estado) => [
              estilos.botaoNav,
              !podeAvancar && estilos.desabilitado,
              podeAvancar && sobre(estado) && { backgroundColor: cores.sobre },
            ]}
          >
            <ArrowRight size={14} color={cores.texto} strokeWidth={1.9} />
          </Pressable>
        </View>
      </View>

      {/* Centro: barra de abas estilo Chrome */}
      <View style={estilos.centroAbas}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={estilos.listaAbas}
        >
          {abas.map((aba, indice) => {
            const ativa = aba.id === abaAtivaId;
            const Icone = ICONES_ABA[aba.icone] ?? House;
            const arrastandoEsta = arrasteVisual?.indiceOrigem === indice;
            const ehAlvoReordenacao =
              arrasteVisual?.modo === 'reordenar' &&
              arrasteVisual.indiceDestino === indice &&
              arrasteVisual.indiceDestino !== arrasteVisual.indiceOrigem;
            const indicadorNaEsquerda =
              ehAlvoReordenacao && arrasteVisual.indiceDestino < arrasteVisual.indiceOrigem;
            const indicadorNaDireita =
              ehAlvoReordenacao && arrasteVisual.indiceDestino > arrasteVisual.indiceOrigem;

            const propsWebAba: Record<string, unknown> =
              Platform.OS === 'web'
                ? {
                    onPointerDown: (e: {
                      clientX?: number;
                      clientY?: number;
                      button?: number;
                      pointerId?: number;
                      currentTarget?: {
                        setPointerCapture?: (id: number) => void;
                        releasePointerCapture?: (id: number) => void;
                      };
                      preventDefault?: () => void;
                    }) => iniciarArrasteAba(aba, indice, e),
                    onContextMenu: (e: { preventDefault?: () => void; stopPropagation?: () => void; clientX?: number; clientY?: number }) => {
                      e.preventDefault?.();
                      e.stopPropagation?.();
                      setMenuPrincipalAberto(false);
                      const maxX = typeof window !== 'undefined' ? Math.max(8, window.innerWidth - 230) : (e.clientX ?? 8);
                      setMenuAba({
                        x: Math.min(e.clientX ?? 8, maxX),
                        y: 40,
                        aba,
                      });
                    },
                    onAuxClick: (e: { button?: number; preventDefault?: () => void }) => {
                      if (e.button === 1 && !aba.fixada) {
                        e.preventDefault?.();
                        aoFecharAba(aba.id);
                      }
                    },
                  }
                : {};

            return (
              <View
                key={aba.id}
                testID={`aba-desktop-${aba.id}`}
                style={[
                  estilos.aba,
                  aba.fixada && estilos.abaFixada,
                  ativa
                    ? {
                        backgroundColor: cores.superficie,
                        borderColor: cores.divisor,
                      }
                    : {
                        backgroundColor: 'transparent',
                        borderColor: 'transparent',
                      },
                  arrastandoEsta && arrasteVisual?.modo === 'reordenar' && {
                    zIndex: 25,
                    backgroundColor: cores.superficie,
                    borderColor: cores.acao,
                    transform: [{ translateX: arrasteVisual.dx }],
                    shadowColor: '#000',
                    shadowOffset: { width: 0, height: 3 },
                    shadowOpacity: 0.22,
                    shadowRadius: 8,
                  },
                  arrastandoEsta && arrasteVisual?.modo !== 'reordenar' && estilos.abaArrastando,
                  indicadorNaEsquerda && { borderLeftWidth: 3, borderLeftColor: cores.acao },
                  indicadorNaDireita && { borderRightWidth: 3, borderRightColor: cores.acao },
                ]}
                {...propsWebAba}
              >
                <Pressable
                  accessibilityRole="tab"
                  accessibilityState={{ selected: ativa }}
                  accessibilityLabel={aba.titulo}
                  onPress={() => aoSelecionarAba(aba.id)}
                  style={estilos.abaBotaoPrincipal}
                >
                  <Icone
                    size={13}
                    color={ativa ? cores.acao : cores.textoSuave}
                    strokeWidth={1.9}
                  />
                  {!aba.fixada ? (
                    <Texto
                      variante="pequeno"
                      numberOfLines={1}
                      style={[
                        estilos.abaTitulo,
                        { color: ativa ? cores.texto : cores.textoSuave },
                        ativa && estilos.abaTituloAtiva,
                      ]}
                    >
                      {aba.titulo}
                    </Texto>
                  ) : null}
                  {aba.alteracoesNaoSalvas ? (
                    <View
                      testID={`aba-suja-${aba.id}`}
                      style={[estilos.bolinhaSuja, { backgroundColor: cores.atencao }]}
                    />
                  ) : null}
                  {aba.fixada ? (
                    <Pin size={10} color={cores.textoSuave} strokeWidth={2} />
                  ) : null}
                </Pressable>

                {!aba.fixada ? (
                  <Pressable
                    testID={`aba-fechar-${aba.id}`}
                    accessibilityRole="button"
                    accessibilityLabel={`Fechar aba ${aba.titulo}`}
                    onPress={() => aoFecharAba(aba.id)}
                    {...(Platform.OS === 'web'
                      ? ({
                          onPointerDown: (e: { stopPropagation?: () => void }) => {
                            e.stopPropagation?.();
                          },
                        } as Record<string, unknown>)
                      : {})}
                    style={(estado) => [
                      estilos.botaoFecharAba,
                      sobre(estado) && { backgroundColor: cores.sobre },
                    ]}
                  >
                    <X size={11} color={cores.textoSuave} strokeWidth={2} />
                  </Pressable>
                ) : null}
              </View>
            );
          })}

          <Pressable
            testID="barra-nova-aba"
            accessibilityRole="button"
            accessibilityLabel="Nova aba (Ctrl+T)"
            onPress={aoAbrirNovaAba}
            style={(estado) => [
              estilos.botaoNovaAba,
              sobre(estado) && { backgroundColor: cores.sobre },
            ]}
          >
            <Plus size={14} color={cores.textoSuave} strokeWidth={2} />
          </Pressable>
        </ScrollView>

        {/* Área livre arrastável entre abas e controles da direita */}
        <View {...propsArrasteLivre} />
      </View>

      {/* Direita: atualização + sync pill + split view + menu ⋮ + controles nativos */}
      <View style={estilos.direita}>
        <SetaAtualizacaoDesktop />
        <Pressable
          testID="barra-sync-pill"
          accessibilityRole="button"
          accessibilityLabel={`Estado de sincronização: ${rotuloSync(estadoSync, pendencias)}`}
          onPress={aoAbrirConflitos}
          style={(estado) => [
            estilos.syncPill,
            {
              backgroundColor: cores.superficie,
              borderColor: cores.divisor,
            },
            sobre(estado) && { backgroundColor: cores.sobre },
          ]}
        >
          <IconeSync size={12} color={corSync} strokeWidth={2} />
          <Texto variante="pequeno" numberOfLines={1} style={[estilos.syncTexto, { color: cores.texto }]}>
            {rotuloSync(estadoSync, pendencias)}
          </Texto>
        </Pressable>

        <Pressable
          testID="barra-split-view"
          accessibilityRole="button"
          accessibilityLabel={divisaoAtiva ? 'Fechar visualização dividida' : 'Abrir visualização dividida'}
          onPress={aoAlternarDivisao}
          style={(estado) => [
            estilos.botaoNav,
            divisaoAtiva && { backgroundColor: cores.acaoSuave },
            sobre(estado) && { backgroundColor: cores.sobre },
          ]}
        >
          <Columns2
            size={14}
            color={divisaoAtiva ? cores.acao : cores.textoSuave}
            strokeWidth={1.9}
          />
        </Pressable>

        <Pressable
          testID="barra-menu-opcoes"
          accessibilityRole="button"
          accessibilityLabel="Menu do aplicativo"
          onPress={(e) => {
            e.stopPropagation?.();
            setMenuAba(null);
            setMenuPrincipalAberto((v) => !v);
          }}
          style={(estado) => [
            estilos.botaoNav,
            menuPrincipalAberto && { backgroundColor: cores.sobre },
            sobre(estado) && { backgroundColor: cores.sobre },
          ]}
        >
          <Ellipsis size={15} color={cores.texto} strokeWidth={1.9} />
        </Pressable>

        <View style={[estilos.divisorControles, { backgroundColor: cores.divisor }]} />

        <View style={estilos.controlesJanela}>
          <Pressable
            testID="janela-btn-minimizar"
            accessibilityRole="button"
            accessibilityLabel="Minimizar janela"
            onPress={() => void invocarComandoDesktop<void>('janela_minimizar').catch(() => undefined)}
            style={(estado) => [
              estilos.botaoControleJanela,
              sobre(estado) && { backgroundColor: cores.sobre },
            ]}
          >
            <Minus size={14} color={cores.texto} strokeWidth={1.8} />
          </Pressable>
          <Pressable
            testID="janela-btn-maximizar"
            accessibilityRole="button"
            accessibilityLabel="Maximizar ou restaurar janela"
            onPress={() =>
              void invocarComandoDesktop<boolean>('janela_alternar_maximizar').catch(() => undefined)
            }
            style={(estado) => [
              estilos.botaoControleJanela,
              sobre(estado) && { backgroundColor: cores.sobre },
            ]}
          >
            <Square size={12} color={cores.texto} strokeWidth={1.8} />
          </Pressable>
          <Pressable
            testID="janela-btn-fechar"
            accessibilityRole="button"
            accessibilityLabel="Fechar janela"
            onHoverIn={() => setHoverFecharJanela(true)}
            onHoverOut={() => setHoverFecharJanela(false)}
            onPress={aoFecharJanela}
            style={[
              estilos.botaoControleJanela,
              hoverFecharJanela && { backgroundColor: '#E81123' },
            ]}
          >
            <X size={14} color={hoverFecharJanela ? '#FFFFFF' : cores.texto} strokeWidth={1.9} />
          </Pressable>
        </View>
      </View>

      {/* Menu contextual da aba (botão direito) */}
      {menuAba ? (
        <View
          testID="menu-contexto-aba"
          style={[
            estilos.menuFlutuante,
            {
              left: menuAba.x,
              top: menuAba.y,
              backgroundColor: cores.superficie,
              borderColor: cores.borda,
            },
          ]}
        >
          <ItemMenuAba
            rotulo="Duplicar aba"
            aoTocar={() => {
              const id = menuAba.aba.id;
              setMenuAba(null);
              aoDuplicarAba(id);
            }}
          />
          <ItemMenuAba
            rotulo={menuAba.aba.fixada ? 'Desafixar aba' : 'Fixar aba'}
            aoTocar={() => {
              const id = menuAba.aba.id;
              setMenuAba(null);
              aoAlternarFixarAba(id);
            }}
          />
          <ItemMenuAba
            rotulo="Abrir lado a lado"
            aoTocar={() => {
              const aba = menuAba.aba;
              setMenuAba(null);
              aoAbrirAbaLadoALado(aba);
            }}
          />
          <ItemMenuAba
            rotulo="Mover para nova janela"
            aoTocar={() => {
              const aba = menuAba.aba;
              setMenuAba(null);
              aoDestacarAba(aba);
            }}
          />
          <View style={[estilos.separadorMenu, { backgroundColor: cores.divisor }]} />
          <ItemMenuAba
            rotulo="Fechar outras abas"
            aoTocar={() => {
              const id = menuAba.aba.id;
              setMenuAba(null);
              aoFecharOutrasAbas(id);
            }}
          />
          <ItemMenuAba
            rotulo="Fechar abas à direita"
            aoTocar={() => {
              const id = menuAba.aba.id;
              setMenuAba(null);
              aoFecharAbasADireita(id);
            }}
          />
          {!menuAba.aba.fixada ? (
            <ItemMenuAba
              rotulo="Fechar aba"
              aoTocar={() => {
                const id = menuAba.aba.id;
                setMenuAba(null);
                aoFecharAba(id);
              }}
            />
          ) : null}
        </View>
      ) : null}

      {/* Menu discreto ⋮ */}
      {menuPrincipalAberto ? (
        <View
          testID="menu-principal-desktop"
          style={[
            estilos.menuFlutuante,
            estilos.menuDireita,
            {
              backgroundColor: cores.superficie,
              borderColor: cores.borda,
            },
          ]}
        >
          <ItemMenuAba
            rotulo="Busca global"
            atalho="Ctrl+K"
            aoTocar={() => {
              setMenuPrincipalAberto(false);
              aoAbrirBuscaGlobal();
            }}
          />
          <ItemMenuAba
            rotulo="Nova janela"
            atalho="Ctrl+N"
            aoTocar={() => {
              setMenuPrincipalAberto(false);
              aoAbrirNovaJanela();
            }}
          />
          <ItemMenuAba
            rotulo="Atalhos de teclado"
            atalho="Ctrl+/"
            aoTocar={() => {
              setMenuPrincipalAberto(false);
              aoAbrirAtalhos();
            }}
          />
          <View style={[estilos.separadorMenu, { backgroundColor: cores.divisor }]} />
          <View style={estilos.linhaZoom}>
            <Texto variante="pequeno" style={{ color: cores.texto }}>
              Zoom
            </Texto>
            <View style={estilos.botoesZoom}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Diminuir zoom"
                onPress={() => aoMudarZoom('menos')}
                style={(estado) => [estilos.botaoZoom, sobre(estado) && { backgroundColor: cores.sobre }]}
              >
                <Texto variante="pequeno">−</Texto>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Redefinir zoom para 100%"
                onPress={() => aoMudarZoom('reset')}
                style={(estado) => [estilos.botaoZoomTexto, sobre(estado) && { backgroundColor: cores.sobre }]}
              >
                <Texto variante="pequeno" numerico>
                  {zoomPercentual}%
                </Texto>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Aumentar zoom"
                onPress={() => aoMudarZoom('mais')}
                style={(estado) => [estilos.botaoZoom, sobre(estado) && { backgroundColor: cores.sobre }]}
              >
                <Texto variante="pequeno">+</Texto>
              </Pressable>
            </View>
          </View>
          <ItemMenuAba
            rotulo="Tela cheia"
            atalho="F11"
            aoTocar={() => {
              setMenuPrincipalAberto(false);
              aoAlternarTelaCheia();
            }}
          />
          <View style={[estilos.separadorMenu, { backgroundColor: cores.divisor }]} />
          <ItemMenuAba
            rotulo="Sobre e diagnóstico"
            aoTocar={() => {
              setMenuPrincipalAberto(false);
              aoAbrirSobre();
            }}
          />
          <ItemMenuAba
            rotulo="Sair do Overtraining"
            perigo
            aoTocar={() => {
              setMenuPrincipalAberto(false);
              aoSair();
            }}
          />
        </View>
      ) : null}

      {/* Prévia flutuante ao arrastar aba para fora (destacar ou encaixar em outra janela) */}
      {arrasteVisual && arrasteVisual.modo !== 'reordenar' ? (
        <View
          pointerEvents="none"
          testID="previa-arraste-aba"
          style={[
            estilos.previaFlutuante,
            {
              left: Math.min(
                Math.max(12, arrasteVisual.clientX - 116),
                typeof window !== 'undefined' ? Math.max(12, window.innerWidth - 244) : arrasteVisual.clientX,
              ),
              top: Math.min(
                Math.max(46, arrasteVisual.clientY + 14),
                typeof window !== 'undefined' ? Math.max(46, window.innerHeight - 96) : arrasteVisual.clientY,
              ),
              backgroundColor: cores.superficie,
              borderColor: arrasteVisual.modo === 'encaixar' ? cores.sucesso : cores.acao,
            },
          ]}
        >
          <View style={[estilos.previaTopo, { borderBottomColor: cores.divisor }]}>
            <View style={[estilos.pontoMarca, { backgroundColor: arrasteVisual.modo === 'encaixar' ? cores.sucesso : cores.acao }]} />
            <Texto variante="pequeno" numberOfLines={1} style={{ color: cores.texto, fontWeight: '600', flex: 1 }}>
              {arrasteVisual.aba.titulo}
            </Texto>
          </View>
          <View style={estilos.previaCorpo}>
            <Texto
              variante="pequeno"
              style={{
                color: arrasteVisual.modo === 'encaixar' ? cores.sucesso : cores.acao,
                fontWeight: '600',
                fontSize: 12,
              }}
            >
              {arrasteVisual.modo === 'encaixar'
                ? 'Solte para encaixar nesta janela'
                : 'Solte para abrir em nova janela'}
            </Texto>
            <Texto variante="pequeno" style={{ color: cores.textoSuave, fontSize: 11 }}>
              Esc cancela
            </Texto>
          </View>
        </View>
      ) : null}
    </View>
  );
}

function ItemMenuAba({
  rotulo,
  atalho,
  perigo,
  aoTocar,
}: {
  rotulo: string;
  atalho?: string;
  perigo?: boolean;
  aoTocar: () => void;
}) {
  const { cores } = useTema();
  return (
    <Pressable
      accessibilityRole="menuitem"
      onPress={aoTocar}
      style={(estado) => [
        estilos.itemMenu,
        sobre(estado) && { backgroundColor: cores.sobre },
      ]}
    >
      <Texto variante="pequeno" style={{ color: perigo ? cores.perigo : cores.texto }}>
        {rotulo}
      </Texto>
      {atalho ? (
        <Texto variante="pequeno" cor="suave" style={estilos.atalhoMenu}>
          {atalho}
        </Texto>
      ) : null}
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  barra: {
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingLeft: 10,
    zIndex: 500,
  },
  esquerda: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  marca: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pontoMarca: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  textoMarca: {
    fontFamily: fontes.semi,
    fontSize: 12,
  },
  badgeHomolog: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    borderWidth: 1,
  },
  textoHomolog: {
    fontFamily: fontes.semi,
    fontSize: 9,
    letterSpacing: 0.4,
  },
  controlesHistorico: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  botaoNav: {
    width: 26,
    height: 26,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  desabilitado: {
    opacity: 0.35,
  },
  centroAbas: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 6,
    height: '100%',
  },
  listaAbas: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 3,
    paddingTop: 5,
  },
  aba: {
    height: 31,
    maxWidth: 185,
    minWidth: 96,
    flexDirection: 'row',
    alignItems: 'center',
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: 0,
    paddingLeft: 9,
    paddingRight: 5,
    gap: 4,
  },
  abaFixada: {
    minWidth: 42,
    maxWidth: 48,
    paddingHorizontal: 8,
    justifyContent: 'center',
  },
  abaArrastando: {
    opacity: 0.55,
  },
  abaBotaoPrincipal: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: '100%',
  },
  abaTitulo: {
    flex: 1,
    fontSize: 12,
  },
  abaTituloAtiva: {
    fontFamily: fontes.medio,
  },
  bolinhaSuja: {
    width: 6,
    height: 6,
    borderRadius: 3,
    flexShrink: 0,
  },
  botaoFecharAba: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  botaoNovaAba: {
    width: 26,
    height: 26,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  areaArrasteLivre: {
    flex: 1,
    minWidth: 24,
    height: '100%',
  },
  // Sem espaço, quem cede é o texto da sincronização (o rótulo acessível continua inteiro), nunca os botões da janela.
  direita: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 1,
    minWidth: 0,
    height: '100%',
  },
  syncPill: {
    height: 24,
    flexShrink: 1,
    minWidth: 30,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  syncTexto: {
    flexShrink: 1,
    fontSize: 11,
    fontFamily: fontes.medio,
  },
  divisorControles: {
    width: StyleSheet.hairlineWidth,
    height: 18,
    marginHorizontal: 2,
  },
  controlesJanela: {
    flexDirection: 'row',
    alignItems: 'center',
    height: '100%',
  },
  botaoControleJanela: {
    width: 42,
    // A barra tem 40 com a borda de baixo dentro: altura fixa de 40 sai da janela por meio pixel.
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuFlutuante: {
    position: 'absolute',
    minWidth: 220,
    borderRadius: 10,
    borderWidth: 1,
    paddingVertical: 5,
    zIndex: 9999,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.24,
    shadowRadius: 14,
    elevation: 12,
  },
  menuDireita: {
    top: 40,
    right: 126,
  },
  itemMenu: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 7,
    gap: 12,
  },
  atalhoMenu: {
    fontFamily: fontes.mono,
    fontSize: 11,
  },
  separadorMenu: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 4,
  },
  linhaZoom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  botoesZoom: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  botaoZoom: {
    width: 24,
    height: 24,
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  botaoZoomTexto: {
    paddingHorizontal: 6,
    height: 24,
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previaFlutuante: {
    position: 'fixed' as never,
    width: 232,
    borderRadius: 10,
    borderWidth: 1.5,
    zIndex: 10000,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.28,
    shadowRadius: 20,
    elevation: 16,
  },
  previaTopo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  previaCorpo: {
    paddingHorizontal: 10,
    paddingVertical: 9,
    gap: 2,
  },
});
