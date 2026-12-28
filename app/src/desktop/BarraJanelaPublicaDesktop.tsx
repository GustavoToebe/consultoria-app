import { Minus, Square, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, useColorScheme, View } from 'react-native';

import { ehDesktop } from '../plataforma/ambiente';
import { invocarComandoDesktop, type InfoAmbienteDesktop } from '../plataforma/ponteDesktop';
import { useTemaOpcional } from '../tema/TemaProvider';
import { paletaDe } from '../tema/tokens';
import { sobre } from '../ui/sobre';
import {
  ehPainelEmbutidoSplitView,
  useBarraCompletaDesktopAtiva,
} from './barraJanelaDesktop';

export interface BarraJanelaPublicaDesktopProps {
  /** Mantida opcional para compatibilidade com chamadas existentes; a visibilidade é controlada pelo registro reativo. */
  caminho?: string;
}

/**
 * Barra superior minimalista (34 px) para a janela frameless do Overtraining Desktop.
 * Renderiza automaticamente sempre que estivermos no Desktop fora de um painel embutido (`?ovt_painel=1`)
 * e nenhuma `BarraSuperiorDesktop` completa estiver montada (cobrindo carregamento inicial, login,
 * termos de uso, troca de senha/MFA, teste encerrado, acesso pausado e telas de erro).
 */
export function BarraJanelaPublicaDesktop(_props: BarraJanelaPublicaDesktopProps) {
  const tema = useTemaOpcional();
  const esquemaSistema = useColorScheme();
  const barraCompletaAtiva = useBarraCompletaDesktopAtiva();
  const [emHomologacao, setEmHomologacao] = useState(false);

  const deveExibir = ehDesktop() && !ehPainelEmbutidoSplitView() && !barraCompletaAtiva;

  useEffect(() => {
    if (!deveExibir) return;
    let ativo = true;
    void invocarComandoDesktop<InfoAmbienteDesktop>('obter_info_ambiente')
      .then((info) => {
        if (ativo && info) {
          setEmHomologacao(info.ambiente !== 'producao' || Boolean(info.emDesenvolvimento));
        }
      })
      .catch(() => undefined);
    return () => {
      ativo = false;
    };
  }, [deveExibir]);

  if (!deveExibir) {
    return null;
  }

  const paletaFallback = paletaDe(esquemaSistema === 'light' ? 'CLARO' : 'ESCURO');
  const cores = tema?.cores ?? paletaFallback.cores;
  const modo = tema?.modo ?? paletaFallback.modo;
  const escuro = modo === 'ESCURO';

  const fundoBarra = escuro ? cores.superficie2 : cores.superficie;
  const corTexto = cores.texto;
  const corBorda = cores.divisor;

  const propsArraste =
    Platform.OS === 'web'
      ? ({
          onMouseDown: (e: { button?: number; detail?: number }) => {
            if (e.button !== undefined && e.button !== 0) return;
            if (e.detail === 2) {
              void invocarComandoDesktop('janela_alternar_maximizar').catch(() => undefined);
              return;
            }
            void invocarComandoDesktop('janela_iniciar_arraste').catch(() => undefined);
          },
          onDoubleClick: () => {
            void invocarComandoDesktop('janela_alternar_maximizar').catch(() => undefined);
          },
        } as Record<string, unknown>)
      : {};

  return (
    <View
      testID="barra-janela-publica-desktop"
      style={[
        estilos.barra,
        {
          backgroundColor: fundoBarra,
          borderBottomColor: corBorda,
        },
      ]}
    >
      <View testID="barra-publica-arraste" style={estilos.areaArraste} {...propsArraste}>
        <View style={[estilos.pontoMarca, { backgroundColor: cores.acao }]} />
        <Text style={[estilos.marca, { color: corTexto }]} numberOfLines={1}>
          Overtraining
        </Text>
        {emHomologacao ? (
          <View
            testID="barra-publica-homolog"
            style={[
              estilos.badgeHomolog,
              {
                backgroundColor: cores.atencaoSuave,
                borderColor: cores.atencao,
              },
            ]}
          >
            <Text style={[estilos.textoHomolog, { color: cores.atencao }]}>HOMOLOG</Text>
          </View>
        ) : null}
      </View>

      <View style={estilos.controles}>
        <Pressable
          testID="barra-publica-minimizar"
          accessibilityRole="button"
          accessibilityLabel="Minimizar janela"
          onPress={() => {
            void invocarComandoDesktop('janela_minimizar').catch(() => undefined);
          }}
          style={(estado) => [
            estilos.botaoControle,
            (sobre(estado) || (estado as { focused?: boolean }).focused) && {
              backgroundColor: cores.sobre,
            },
          ]}
        >
          <Minus size={14} color={corTexto} strokeWidth={1.8} />
        </Pressable>
        <Pressable
          testID="barra-publica-maximizar"
          accessibilityRole="button"
          accessibilityLabel="Maximizar ou restaurar janela"
          onPress={() => {
            void invocarComandoDesktop('janela_alternar_maximizar').catch(() => undefined);
          }}
          style={(estado) => [
            estilos.botaoControle,
            (sobre(estado) || (estado as { focused?: boolean }).focused) && {
              backgroundColor: cores.sobre,
            },
          ]}
        >
          <Square size={12} color={corTexto} strokeWidth={1.8} />
        </Pressable>
        <Pressable
          testID="barra-publica-fechar"
          accessibilityRole="button"
          accessibilityLabel="Fechar janela"
          onPress={() => {
            void invocarComandoDesktop('janela_fechar').catch(() => undefined);
          }}
          style={(estado) => [
            estilos.botaoControle,
            (sobre(estado) || (estado as { focused?: boolean }).focused) && estilos.botaoFecharAtivo,
          ]}
        >
          {(estado) => {
            const ativo = sobre(estado) || Boolean((estado as { focused?: boolean }).focused);
            return <X size={14} color={ativo ? '#FFFFFF' : corTexto} strokeWidth={1.9} />;
          }}
        </Pressable>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  barra: {
    height: 34,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    paddingLeft: 12,
    userSelect: 'none' as never,
  },
  areaArraste: {
    flex: 1,
    height: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pontoMarca: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  marca: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  badgeHomolog: {
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  textoHomolog: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  controles: {
    flexDirection: 'row',
    alignItems: 'center',
    height: '100%',
  },
  botaoControle: {
    width: 42,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  botaoFecharAtivo: {
    backgroundColor: '#E81123',
  },
});
