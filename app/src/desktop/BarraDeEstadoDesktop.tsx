import {
  AlertTriangle,
  AppWindow,
  CheckCircle2,
  CloudOff,
  Info,
  Keyboard,
  RefreshCw,
} from 'lucide-react-native';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { ehDesktop } from '../plataforma/ambiente';
import { useTema } from '../tema/TemaProvider';
import { espaco, fontes } from '../tema/tokens';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';
import { ehMacOS, formatarAtalho } from './atalhos';

export type EstadoSincronizacaoDesktop =
  | 'sincronizado'
  | 'salvo_localmente'
  | 'sincronizando'
  | 'precisa_revisao';

export interface BarraDeEstadoDesktopProps {
  estadoSync: EstadoSincronizacaoDesktop;
  /** Quantidade de alterações pendentes quando `estadoSync === 'salvo_localmente'`. */
  pendencias?: number;
  /** Destaca discretamente quando há atualização disponível. */
  atualizacaoDisponivel?: boolean;
  /** Exibe a barra mesmo fora do WebView Tauri (uso em prévias ou testes). */
  forcarExibicao?: boolean;
  aoAbrirConflitos?: () => void;
  aoAbrirNovaJanela?: () => void;
  aoAbrirAtalhos?: () => void;
  aoVerificarAtualizacoes?: () => void;
  aoAbrirSobre?: () => void;
}

interface ConfigEstado {
  rotulo: string;
  cor: string;
  fundo: string;
}

function obterConfigEstado(
  estado: EstadoSincronizacaoDesktop,
  pendencias: number,
  cores: ReturnType<typeof useTema>['cores'],
): ConfigEstado {
  switch (estado) {
    case 'sincronizado':
      return {
        rotulo: 'Sincronizado',
        cor: cores.sucesso,
        fundo: cores.sucessoSuave,
      };
    case 'salvo_localmente':
      return {
        rotulo:
          pendencias > 0
            ? `Salvo neste computador (${pendencias})`
            : 'Salvo neste computador',
        cor: cores.atencao,
        fundo: cores.atencaoSuave,
      };
    case 'sincronizando':
      return {
        rotulo: 'Sincronizando',
        cor: cores.informacao,
        fundo: cores.informacaoSuave,
      };
    case 'precisa_revisao':
      return {
        rotulo: 'Precisa de revisão',
        cor: cores.perigo,
        fundo: cores.perigoSuave,
      };
  }
}

function IconeEstado({
  estado,
  cor,
}: {
  estado: EstadoSincronizacaoDesktop;
  cor: string;
}) {
  switch (estado) {
    case 'sincronizado':
      return <CheckCircle2 size={13} color={cor} strokeWidth={2} />;
    case 'salvo_localmente':
      return <CloudOff size={13} color={cor} strokeWidth={2} />;
    case 'sincronizando':
      return <RefreshCw size={13} color={cor} strokeWidth={2} />;
    case 'precisa_revisao':
      return <AlertTriangle size={13} color={cor} strokeWidth={2} />;
  }
}

interface AcaoRodapeProps {
  rotulo: string;
  rotuloAcessivel: string;
  icone: React.ReactNode;
  aoTocar: () => void;
  destaquePonto?: boolean;
  testID?: string;
}

function AcaoRodape({
  rotulo,
  rotuloAcessivel,
  icone,
  aoTocar,
  destaquePonto,
  testID,
}: AcaoRodapeProps) {
  const { cores } = useTema();

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={rotuloAcessivel}
      onPress={aoTocar}
      style={(estado) => [
        estilos.botaoAcao,
        sobre(estado) && { backgroundColor: cores.sobre },
      ]}
    >
      <View style={estilos.iconeComPonto}>
        {icone}
        {destaquePonto ? (
          <View style={[estilos.pontoAtualizacao, { backgroundColor: cores.acao }]} />
        ) : null}
      </View>
      <Texto style={[estilos.textoAcao, { color: cores.textoSuave }]}>{rotulo}</Texto>
    </Pressable>
  );
}

/**
 * Barra de status discreta de rodapé (30 px) exibida exclusivamente no Overtraining Desktop.
 * Mostra o estado de sincronização com as 4 labels oficiais e ações rápidas de janela, atalhos,
 * atualizações e diagnóstico, sem expor nenhum dado sensível ou clínico.
 */
export function BarraDeEstadoDesktop({
  estadoSync,
  pendencias = 0,
  atualizacaoDisponivel = false,
  forcarExibicao = false,
  aoAbrirConflitos,
  aoAbrirNovaJanela,
  aoAbrirAtalhos,
  aoVerificarAtualizacoes,
  aoAbrirSobre,
}: BarraDeEstadoDesktopProps) {
  const { cores } = useTema();

  if (!forcarExibicao && !ehDesktop()) {
    return null;
  }

  const config = obterConfigEstado(estadoSync, pendencias, cores);
  const atalhoGuia = formatarAtalho('guia-atalhos', ehMacOS());
  const statusClicavel =
    (estadoSync === 'precisa_revisao' ||
      (estadoSync === 'salvo_localmente' && pendencias > 0)) &&
    typeof aoAbrirConflitos === 'function';
  const rotuloAcessivelStatus =
    estadoSync === 'precisa_revisao'
      ? 'Precisa de revisão. Abrir resolução de conflitos.'
      : `Salvo neste computador (${pendencias}). Abrir pendências de sincronização.`;

  const indicadorConteudo = (
    <View style={[estilos.pilulaEstado, { backgroundColor: config.fundo }]}>
      <IconeEstado estado={estadoSync} cor={config.cor} />
      <Texto style={[estilos.textoEstado, { color: config.cor }]}>{config.rotulo}</Texto>
    </View>
  );

  const estiloWeb =
    Platform.OS === 'web'
      ? ({ userSelect: 'none' } as Record<string, unknown>)
      : undefined;

  return (
    <View
      testID="barra-estado-desktop"
      accessibilityRole="summary"
      style={[
        estilos.barra,
        {
          backgroundColor: cores.fundo,
          borderTopColor: cores.divisor,
        },
        estiloWeb,
      ]}
    >
      <View style={estilos.esquerda}>
        {statusClicavel ? (
          <Pressable
            testID="barra-estado-conflitos"
            accessibilityRole="button"
            accessibilityLabel={rotuloAcessivelStatus}
            onPress={aoAbrirConflitos}
            style={(estado) => [
              estilos.pilulaClicavel,
              sobre(estado) && { opacity: 0.85 },
            ]}
          >
            {indicadorConteudo}
          </Pressable>
        ) : (
          <View testID="barra-estado-indicador">{indicadorConteudo}</View>
        )}
      </View>

      <View style={estilos.direita}>
        {aoAbrirNovaJanela ? (
          <AcaoRodape
            testID="barra-estado-nova-janela"
            rotulo="Nova janela"
            rotuloAcessivel="Abrir tela atual em nova janela"
            icone={<AppWindow size={13} color={cores.textoSuave} strokeWidth={1.8} />}
            aoTocar={aoAbrirNovaJanela}
          />
        ) : null}

        {aoAbrirAtalhos ? (
          <AcaoRodape
            testID="barra-estado-atalhos"
            rotulo={atalhoGuia}
            rotuloAcessivel={`Abrir guia de atalhos de teclado (${atalhoGuia})`}
            icone={<Keyboard size={13} color={cores.textoSuave} strokeWidth={1.8} />}
            aoTocar={aoAbrirAtalhos}
          />
        ) : null}

        {aoVerificarAtualizacoes ? (
          <AcaoRodape
            testID="barra-estado-atualizacoes"
            rotulo={atualizacaoDisponivel ? 'Atualização disponível' : 'Atualizações'}
            rotuloAcessivel="Verificar atualizações do aplicativo desktop"
            icone={<RefreshCw size={13} color={cores.textoSuave} strokeWidth={1.8} />}
            destaquePonto={atualizacaoDisponivel}
            aoTocar={aoVerificarAtualizacoes}
          />
        ) : null}

        {aoAbrirSobre ? (
          <AcaoRodape
            testID="barra-estado-sobre"
            rotulo="Sobre"
            rotuloAcessivel="Sobre o Overtraining Desktop e Diagnóstico"
            icone={<Info size={13} color={cores.textoSuave} strokeWidth={1.8} />}
            aoTocar={aoAbrirSobre}
          />
        ) : null}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  barra: {
    height: 30,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: espaco(1.5),
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  esquerda: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco(1),
  },
  direita: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco(0.5),
  },
  pilulaClicavel: {
    borderRadius: 6,
  },
  pilulaEstado: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    height: 22,
    borderRadius: 6,
  },
  textoEstado: {
    fontFamily: fontes.semi,
    fontSize: 11,
    lineHeight: 14,
  },
  botaoAcao: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    height: 22,
    borderRadius: 6,
  },
  textoAcao: {
    fontFamily: fontes.medio,
    fontSize: 11,
    lineHeight: 14,
  },
  iconeComPonto: {
    position: 'relative',
  },
  pontoAtualizacao: {
    position: 'absolute',
    top: -2,
    right: -3,
    width: 6,
    height: 6,
    borderRadius: 3,
  },
});
