import { Component, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BarraJanelaPublicaDesktop } from './BarraJanelaPublicaDesktop';

interface ErrorBoundaryDesktopProps {
  children: ReactNode;
}

interface ErrorBoundaryDesktopEstado {
  temErro: boolean;
}

/**
 * Limite de erro leve para a raiz do aplicativo.
 * Em caso de falha inesperada de renderização, preserva a `BarraJanelaPublicaDesktop`
 * (mantendo arraste e controles de janela funcionais no Desktop frameless) e oferece
 * um botão para recarregar o aplicativo.
 */
export class ErrorBoundaryDesktop extends Component<
  ErrorBoundaryDesktopProps,
  ErrorBoundaryDesktopEstado
> {
  override state: ErrorBoundaryDesktopEstado = { temErro: false };

  static getDerivedStateFromError(): ErrorBoundaryDesktopEstado {
    return { temErro: true };
  }

  private readonly recarregar = () => {
    if (typeof window !== 'undefined' && typeof window.location?.reload === 'function') {
      window.location.reload();
      return;
    }
    this.setState({ temErro: false });
  };

  override render() {
    if (!this.state.temErro) {
      return this.props.children;
    }

    return (
      <View testID="error-boundary-desktop" style={estilos.container}>
        <BarraJanelaPublicaDesktop />
        <View style={estilos.conteudo}>
          <Text style={estilos.titulo}>Algo deu errado</Text>
          <Text style={estilos.descricao}>
            Ocorreu um erro inesperado ao exibir esta tela. Recarregue o aplicativo para continuar.
          </Text>
          <Pressable
            testID="error-boundary-recarregar"
            accessibilityRole="button"
            accessibilityLabel="Recarregar aplicativo"
            onPress={this.recarregar}
            style={({ pressed }) => [estilos.botao, pressed && estilos.botaoPressionado]}
          >
            <Text style={estilos.textoBotao}>Recarregar aplicativo</Text>
          </Pressable>
        </View>
      </View>
    );
  }
}

const estilos = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0E0F12',
  },
  conteudo: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  titulo: {
    fontSize: 18,
    fontWeight: '600',
    color: '#F4F4F5',
    textAlign: 'center',
  },
  descricao: {
    fontSize: 14,
    color: '#A1A1AA',
    textAlign: 'center',
    maxWidth: 420,
    lineHeight: 20,
  },
  botao: {
    marginTop: 8,
    backgroundColor: '#2563EB',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 8,
  },
  botaoPressionado: {
    opacity: 0.85,
  },
  textoBotao: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
});
