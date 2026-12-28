import AsyncStorage from '@react-native-async-storage/async-storage';
import { PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { useTema } from '../tema/TemaProvider';
import { espaco, RAIO_CONTROLE } from '../tema/tokens';
import { sobre } from '../ui/sobre';
import { useMovimentoReduzido } from '../ui/useMovimentoReduzido';

const PREFIXO_PERSISTENCIA = 'overtraining:desktop:paineis:';
const LARGURA_TRILHO_RECOLHIDO = 36;
const LARGURA_DIVISOR = 8;
const PASSO_TECLADO = 16;
const PASSO_TECLADO_RAPIDO = 48;

interface EstadoPersistidoPaineis {
  larguraEsquerdo?: number;
  larguraDireito?: number;
  esquerdoRecolhido?: boolean;
  direitoRecolhido?: boolean;
}

export interface PaineisRedimensionaveisProps {
  esquerdo: ReactNode;
  principal: ReactNode;
  direito?: ReactNode;
  larguraInicialEsquerdo?: number;
  larguraMinEsquerdo?: number;
  larguraMaxEsquerdo?: number;
  larguraInicialDireito?: number;
  larguraMinDireito?: number;
  larguraMaxDireito?: number;
  larguraMinPrincipal?: number;
  esquerdoRecolhivel?: boolean;
  direitoRecolhivel?: boolean;
  esquerdoRecolhidoInicial?: boolean;
  direitoRecolhidoInicial?: boolean;
  rotuloEsquerdo?: string;
  rotuloDireito?: string;
  /** Chave opcional para persistir larguras e estado recolhido no `AsyncStorage`. */
  chavePersistencia?: string;
  /** Sobrescreve a largura disponível (útil em layouts controlados e testes). */
  larguraContainer?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

function limitar(valor: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, valor));
}

interface DivisorProps {
  lado: 'esquerdo' | 'direito';
  valorAtual: number;
  min: number;
  max: number;
  recolhido: boolean;
  recolhivel: boolean;
  rotulo: string;
  aoMudarLargura: (novaLargura: number) => void;
  aoAlternarRecolher: () => void;
  testID: string;
}

function DivisorRedimensionavel({
  lado,
  valorAtual,
  min,
  max,
  recolhido,
  recolhivel,
  rotulo,
  aoMudarLargura,
  aoAlternarRecolher,
  testID,
}: DivisorProps) {
  const { cores } = useTema();
  const [arrastando, setArrastando] = useState(false);
  const [hover, setHover] = useState(false);
  const [focado, setFocado] = useState(false);
  const inicioRef = useRef<{ x: number; largura: number } | null>(null);
  const limparArrasteRef = useRef<(() => void) | null>(null);

  useEffect(() => () => limparArrasteRef.current?.(), []);

  const iniciarArrasteWeb = useCallback(
    (e: { clientX?: number; preventDefault?: () => void }) => {
      if (Platform.OS !== 'web' || typeof window === 'undefined' || recolhido) {
        return;
      }
      e.preventDefault?.();
      limparArrasteRef.current?.();
      inicioRef.current = { x: e.clientX ?? 0, largura: valorAtual };
      setArrastando(true);

      const aoMover = (ev: PointerEvent) => {
        if (!inicioRef.current) return;
        const delta = ev.clientX - inicioRef.current.x;
        const ajustado = lado === 'esquerdo'
          ? inicioRef.current.largura + delta
          : inicioRef.current.largura - delta;
        aoMudarLargura(limitar(ajustado, min, max));
      };

      const limparListeners = () => {
        inicioRef.current = null;
        window.removeEventListener('pointermove', aoMover);
        window.removeEventListener('pointerup', aoSoltar);
        window.removeEventListener('pointercancel', aoSoltar);
        limparArrasteRef.current = null;
      };

      const aoSoltar = () => {
        limparListeners();
        setArrastando(false);
      };

      limparArrasteRef.current = limparListeners;
      window.addEventListener('pointermove', aoMover);
      window.addEventListener('pointerup', aoSoltar);
      window.addEventListener('pointercancel', aoSoltar);
    },
    [aoMudarLargura, lado, max, min, recolhido, valorAtual],
  );

  const aoTeclarWeb = useCallback(
    (e: { key: string; shiftKey?: boolean; preventDefault?: () => void }) => {
      const passo = e.shiftKey ? PASSO_TECLADO_RAPIDO : PASSO_TECLADO;
      if (e.key === 'ArrowLeft') {
        e.preventDefault?.();
        if (recolhido) return;
        const delta = lado === 'esquerdo' ? -passo : passo;
        aoMudarLargura(limitar(valorAtual + delta, min, max));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault?.();
        if (recolhido) return;
        const delta = lado === 'esquerdo' ? passo : -passo;
        aoMudarLargura(limitar(valorAtual + delta, min, max));
      } else if (e.key === 'Home') {
        e.preventDefault?.();
        if (!recolhido) aoMudarLargura(min);
      } else if (e.key === 'End') {
        e.preventDefault?.();
        if (!recolhido) aoMudarLargura(max);
      } else if (e.key === 'Enter' && recolhivel) {
        e.preventDefault?.();
        aoAlternarRecolher();
      }
    },
    [aoAlternarRecolher, aoMudarLargura, lado, max, min, recolhido, recolhivel, valorAtual],
  );

  const ativo = arrastando || hover || focado;
  const propsWeb: Record<string, unknown> =
    Platform.OS === 'web'
      ? {
          role: 'separator',
          tabIndex: 0,
          'aria-orientation': 'vertical',
          'aria-valuenow': recolhido ? 0 : Math.round(valorAtual),
          'aria-valuemin': min,
          'aria-valuemax': max,
          'aria-label': `Redimensionar ${rotulo}`,
          onPointerDown: iniciarArrasteWeb,
          onPointerEnter: () => setHover(true),
          onPointerLeave: () => setHover(false),
          onFocus: () => setFocado(true),
          onBlur: () => setFocado(false),
          onKeyDown: aoTeclarWeb,
          style: [
            estilos.divisor,
            { cursor: recolhido ? 'pointer' : 'col-resize' },
            focado && { outlineWidth: 2, outlineStyle: 'solid', outlineColor: cores.anelFoco },
          ],
        }
      : {
          accessibilityRole: 'adjustable' as const,
          accessibilityLabel: `Redimensionar ${rotulo}`,
          accessibilityValue: { min, max, now: recolhido ? 0 : Math.round(valorAtual) },
          style: estilos.divisor,
        };

  return (
    <View testID={testID} {...propsWeb}>
      <View
        style={[
          estilos.linhaDivisor,
          {
            backgroundColor: ativo ? cores.acao : cores.divisor,
            width: ativo ? 2 : 1,
          },
        ]}
      />
    </View>
  );
}

/**
 * Layout desktop de 2 ou 3 painéis redimensionáveis por mouse e teclado,
 * com suporte a recolhimento, persistência em `AsyncStorage` e fallback responsivo em larguras estreitas.
 */
export function PaineisRedimensionaveis({
  esquerdo,
  principal,
  direito,
  larguraInicialEsquerdo = 280,
  larguraMinEsquerdo = 200,
  larguraMaxEsquerdo = 480,
  larguraInicialDireito = 320,
  larguraMinDireito = 220,
  larguraMaxDireito = 520,
  larguraMinPrincipal = 380,
  esquerdoRecolhivel = true,
  direitoRecolhivel = true,
  esquerdoRecolhidoInicial = false,
  direitoRecolhidoInicial = false,
  rotuloEsquerdo = 'Painel esquerdo',
  rotuloDireito = 'Painel direito',
  chavePersistencia,
  larguraContainer,
  style,
  testID = 'paineis-redimensionaveis',
}: PaineisRedimensionaveisProps) {
  const { cores, bordas } = useTema();
  const reduzido = useMovimentoReduzido();
  const dimensoes = useWindowDimensions();

  const [larguraMedida, setLarguraMedida] = useState<number | null>(null);
  const [larguraEsquerdo, setLarguraEsquerdo] = useState(() =>
    limitar(larguraInicialEsquerdo, larguraMinEsquerdo, larguraMaxEsquerdo),
  );
  const [larguraDireito, setLarguraDireito] = useState(() =>
    limitar(larguraInicialDireito, larguraMinDireito, larguraMaxDireito),
  );
  const [esquerdoRecolhido, setEsquerdoRecolhido] = useState(esquerdoRecolhidoInicial);
  const [direitoRecolhido, setDireitoRecolhido] = useState(direitoRecolhidoInicial);
  const [chaveHidratada, setChaveHidratada] = useState<string | null>(null);
  const hidratado = !chavePersistencia || chaveHidratada === chavePersistencia;

  const temDireito = direito !== undefined && direito !== null;

  useEffect(() => {
    if (!chavePersistencia) {
      return;
    }
    let ativo = true;
    AsyncStorage.getItem(`${PREFIXO_PERSISTENCIA}${chavePersistencia}`)
      .then((bruto) => {
        if (!ativo || !bruto) return;
        const salvo = JSON.parse(bruto) as EstadoPersistidoPaineis;
        if (typeof salvo.larguraEsquerdo === 'number') {
          setLarguraEsquerdo(limitar(salvo.larguraEsquerdo, larguraMinEsquerdo, larguraMaxEsquerdo));
        }
        if (typeof salvo.larguraDireito === 'number') {
          setLarguraDireito(limitar(salvo.larguraDireito, larguraMinDireito, larguraMaxDireito));
        }
        if (typeof salvo.esquerdoRecolhido === 'boolean' && esquerdoRecolhivel) {
          setEsquerdoRecolhido(salvo.esquerdoRecolhido);
        }
        if (typeof salvo.direitoRecolhido === 'boolean' && direitoRecolhivel) {
          setDireitoRecolhido(salvo.direitoRecolhido);
        }
      })
      .catch(() => {
        // Ignora preferência corrompida e mantém padrões.
      })
      .finally(() => {
        if (ativo) setChaveHidratada(chavePersistencia);
      });
    return () => {
      ativo = false;
    };
  }, [
    chavePersistencia,
    direitoRecolhivel,
    esquerdoRecolhivel,
    larguraMaxDireito,
    larguraMaxEsquerdo,
    larguraMinDireito,
    larguraMinEsquerdo,
  ]);

  useEffect(() => {
    if (!chavePersistencia || !hidratado) {
      return;
    }
    const payload: EstadoPersistidoPaineis = {
      larguraEsquerdo,
      larguraDireito,
      esquerdoRecolhido,
      direitoRecolhido,
    };
    void AsyncStorage.setItem(
      `${PREFIXO_PERSISTENCIA}${chavePersistencia}`,
      JSON.stringify(payload),
    ).catch(() => undefined);
  }, [chavePersistencia, direitoRecolhido, esquerdoRecolhido, hidratado, larguraDireito, larguraEsquerdo]);

  const aoMedir = useCallback((evento: LayoutChangeEvent) => {
    const w = evento.nativeEvent.layout.width;
    if (w > 0) {
      setLarguraMedida(w);
    }
  }, []);

  const larguraDisponivel = larguraContainer ?? larguraMedida ?? dimensoes.width;
  const minimoEsquerdoAtual = esquerdoRecolhido ? LARGURA_TRILHO_RECOLHIDO : larguraMinEsquerdo;
  const minimoDireitoAtual = temDireito
    ? direitoRecolhido
      ? LARGURA_TRILHO_RECOLHIDO
      : larguraMinDireito
    : 0;
  const divisoresLargura = temDireito ? LARGURA_DIVISOR * 2 : LARGURA_DIVISOR;
  const minimoNecessario = minimoEsquerdoAtual + larguraMinPrincipal + minimoDireitoAtual + divisoresLargura;

  const modoCompacto = larguraDisponivel > 0 && larguraDisponivel < minimoNecessario;

  const transicaoWeb =
    Platform.OS === 'web' && !reduzido
      ? ({ transitionProperty: 'width', transitionDuration: '160ms', transitionTimingFunction: 'ease' } as Record<string, unknown>)
      : undefined;

  if (modoCompacto) {
    return (
      <View
        testID={testID}
        onLayout={aoMedir}
        style={[estilos.compactoContainer, { backgroundColor: cores.painel }, style]}
      >
        <View
          testID="paineis-modo-compacto"
          style={[
            estilos.blocoCompacto,
            { backgroundColor: cores.superficie, borderColor: cores.divisor, borderWidth: bordas.bloco },
          ]}
        >
          {esquerdo}
        </View>
        <View
          testID="painel-principal"
          style={[
            estilos.blocoCompacto,
            { backgroundColor: cores.superficie, borderColor: cores.divisor, borderWidth: bordas.bloco },
          ]}
        >
          {principal}
        </View>
        {temDireito ? (
          <View
            testID="painel-direito"
            style={[
              estilos.blocoCompacto,
              { backgroundColor: cores.superficie, borderColor: cores.divisor, borderWidth: bordas.bloco },
            ]}
          >
            {direito}
          </View>
        ) : null}
      </View>
    );
  }

  return (
    <View
      testID={testID}
      onLayout={aoMedir}
      style={[estilos.linhaContainer, { backgroundColor: cores.painel }, style]}
    >
      {/* Painel esquerdo */}
      <View
        testID="painel-esquerdo"
        style={[
          estilos.painelLateral,
          {
            width: esquerdoRecolhido ? LARGURA_TRILHO_RECOLHIDO : larguraEsquerdo,
            backgroundColor: cores.superficie,
            borderRightColor: cores.divisor,
          },
          transicaoWeb,
        ]}
      >
        {esquerdoRecolhido ? (
          <Pressable
            testID="botao-expandir-esquerdo"
            accessibilityRole="button"
            accessibilityLabel={`Expandir ${rotuloEsquerdo}`}
            onPress={() => setEsquerdoRecolhido(false)}
            style={(estado) => [
              estilos.botaoTrilho,
              sobre(estado) && { backgroundColor: cores.sobre },
            ]}
          >
            <PanelLeftOpen size={16} color={cores.textoSuave} strokeWidth={1.8} />
          </Pressable>
        ) : (
          <View style={estilos.conteudoPainel}>
            {esquerdoRecolhivel ? (
              <View style={[estilos.barraControlePainel, { borderBottomColor: cores.divisor }]}>
                <Pressable
                  testID="botao-recolher-esquerdo"
                  accessibilityRole="button"
                  accessibilityLabel={`Recolher ${rotuloEsquerdo}`}
                  onPress={() => setEsquerdoRecolhido(true)}
                  style={(estado) => [
                    estilos.botaoRecolher,
                    sobre(estado) && { backgroundColor: cores.sobre },
                  ]}
                >
                  <PanelLeftClose size={15} color={cores.textoSuave} strokeWidth={1.8} />
                </Pressable>
              </View>
            ) : null}
            <View style={estilos.corpoPainel}>{esquerdo}</View>
          </View>
        )}
      </View>

      <DivisorRedimensionavel
        lado="esquerdo"
        valorAtual={larguraEsquerdo}
        min={larguraMinEsquerdo}
        max={larguraMaxEsquerdo}
        recolhido={esquerdoRecolhido}
        recolhivel={esquerdoRecolhivel}
        rotulo={rotuloEsquerdo}
        aoMudarLargura={setLarguraEsquerdo}
        aoAlternarRecolher={() => setEsquerdoRecolhido((atual) => !atual)}
        testID="divisor-esquerdo"
      />

      {/* Painel principal */}
      <View testID="painel-principal" style={[estilos.painelPrincipal, { minWidth: larguraMinPrincipal }]}>
        {principal}
      </View>

      {/* Painel direito opcional */}
      {temDireito ? (
        <>
          <DivisorRedimensionavel
            lado="direito"
            valorAtual={larguraDireito}
            min={larguraMinDireito}
            max={larguraMaxDireito}
            recolhido={direitoRecolhido}
            recolhivel={direitoRecolhivel}
            rotulo={rotuloDireito}
            aoMudarLargura={setLarguraDireito}
            aoAlternarRecolher={() => setDireitoRecolhido((atual) => !atual)}
            testID="divisor-direito"
          />

          <View
            testID="painel-direito"
            style={[
              estilos.painelLateral,
              {
                width: direitoRecolhido ? LARGURA_TRILHO_RECOLHIDO : larguraDireito,
                backgroundColor: cores.superficie,
                borderLeftColor: cores.divisor,
              },
              transicaoWeb,
            ]}
          >
            {direitoRecolhido ? (
              <Pressable
                testID="botao-expandir-direito"
                accessibilityRole="button"
                accessibilityLabel={`Expandir ${rotuloDireito}`}
                onPress={() => setDireitoRecolhido(false)}
                style={(estado) => [
                  estilos.botaoTrilho,
                  sobre(estado) && { backgroundColor: cores.sobre },
                ]}
              >
                <PanelRightOpen size={16} color={cores.textoSuave} strokeWidth={1.8} />
              </Pressable>
            ) : (
              <View style={estilos.conteudoPainel}>
                {direitoRecolhivel ? (
                  <View style={[estilos.barraControlePainelInicio, { borderBottomColor: cores.divisor }]}>
                    <Pressable
                      testID="botao-recolher-direito"
                      accessibilityRole="button"
                      accessibilityLabel={`Recolher ${rotuloDireito}`}
                      onPress={() => setDireitoRecolhido(true)}
                      style={(estado) => [
                        estilos.botaoRecolher,
                        sobre(estado) && { backgroundColor: cores.sobre },
                      ]}
                    >
                      <PanelRightClose size={15} color={cores.textoSuave} strokeWidth={1.8} />
                    </Pressable>
                  </View>
                ) : null}
                <View style={estilos.corpoPainel}>{direito}</View>
              </View>
            )}
          </View>
        </>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  linhaContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'stretch',
    overflow: 'hidden',
  },
  painelLateral: {
    flexShrink: 0,
    overflow: 'hidden',
  },
  painelPrincipal: {
    flex: 1,
    overflow: 'hidden',
  },
  conteudoPainel: {
    flex: 1,
  },
  corpoPainel: {
    flex: 1,
  },
  barraControlePainel: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: espaco(0.75),
    paddingVertical: espaco(0.5),
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  barraControlePainelInicio: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    paddingHorizontal: espaco(0.75),
    paddingVertical: espaco(0.5),
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  botaoRecolher: {
    width: 28,
    height: 28,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  botaoTrilho: {
    flex: 1,
    alignItems: 'center',
    paddingTop: espaco(1),
  },
  divisor: {
    width: LARGURA_DIVISOR,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  linhaDivisor: {
    height: '100%',
  },
  compactoContainer: {
    flex: 1,
    flexDirection: 'column',
    gap: espaco(1.5),
    padding: espaco(1),
  },
  blocoCompacto: {
    borderRadius: RAIO_CONTROLE,
    overflow: 'hidden',
  },
});
