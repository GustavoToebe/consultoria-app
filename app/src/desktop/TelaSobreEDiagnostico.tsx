import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Clipboard from 'expo-clipboard';
import { Check, Copy, Laptop, RefreshCw, ShieldCheck } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { Switch } from '../components/ui/switch';
import { ehDesktop, sistemaDesktop } from '../plataforma/ambiente';
import {
  invocarComandoDesktop,
  type AmbienteExecucaoDesktop,
  type InfoAmbienteDesktop,
} from '../plataforma/ponteDesktop';
import { useTema } from '../tema/TemaProvider';
import { espaco, fontes, LARGURA_FOLHA_LARGA, RAIO_CONTROLE } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { Folha } from '../ui/Folha';
import { Texto } from '../ui/Texto';
import { useTeclado } from '../ui/usoWeb';
import type { EstadoSincronizacaoDesktop } from './BarraDeEstadoDesktop';

export const CHAVE_COMPUTADOR_COMPARTILHADO = 'overtraining:desktop:computador_compartilhado';

export type CanalAtualizacaoDesktop = 'estavel' | 'piloto' | 'dev';

export interface DadosDiagnosticoSanitizado {
  versaoApp: string;
  ambiente: AmbienteExecucaoDesktop;
  sistemaOperacional: string;
  arquitetura: string;
  canalAtualizacao: CanalAtualizacaoDesktop;
  computadorCompartilhado: boolean;
  inicioAutomatico: boolean;
  estadoSync?: EstadoSincronizacaoDesktop;
  geradoEmIso?: string;
}

export interface TelaSobreEDiagnosticoProps {
  visivel: boolean;
  aoFechar: () => void;
  versaoAppPadrao?: string;
  canalAtualizacao?: CanalAtualizacaoDesktop;
  estadoSync?: EstadoSincronizacaoDesktop;
  /** Incrementado para disparar automaticamente a verificação de atualização ao abrir. */
  verificarAtualizacaoGatilho?: number;
  aoVerificarAtualizacoes?: () => Promise<string | void> | string | void;
  aoAlterarInicioAutomatico?: (ativo: boolean) => Promise<void> | void;
  aoAlterarComputadorCompartilhado?: (ativo: boolean) => Promise<void> | void;
}

const ROTULO_AMBIENTE: Record<AmbienteExecucaoDesktop, string> = {
  producao: 'Produção',
  piloto: 'Piloto',
  dev: 'Desenvolvimento',
};

const ROTULO_CANAL: Record<CanalAtualizacaoDesktop, string> = {
  estavel: 'Estável',
  piloto: 'Piloto',
  dev: 'Desenvolvimento',
};

/**
 * Gera texto plano de diagnóstico sanitizado para suporte técnico.
 * Nunca inclui tokens, e-mails, nomes de alunos, caminhos locais ou dados clínicos.
 */
export function gerarResumoDiagnosticoSanitizado(
  dados: DadosDiagnosticoSanitizado,
): string {
  const linhas = [
    'Overtraining Desktop — Diagnóstico sanitizado',
    `Versão: ${dados.versaoApp}`,
    `Ambiente: ${ROTULO_AMBIENTE[dados.ambiente]}`,
    `Canal de atualização: ${ROTULO_CANAL[dados.canalAtualizacao]}`,
    `Sistema operacional: ${dados.sistemaOperacional}`,
    `Arquitetura: ${dados.arquitetura}`,
    `Iniciar com o sistema: ${dados.inicioAutomatico ? 'Ativado' : 'Desativado'}`,
    `Computador compartilhado: ${dados.computadorCompartilhado ? 'Ativado (cache privado offline desativado)' : 'Desativado'}`,
  ];

  if (dados.estadoSync) {
    linhas.push(`Estado de sincronização: ${dados.estadoSync}`);
  }

  linhas.push(`Gerado em: ${dados.geradoEmIso ?? new Date().toISOString()}`);
  return linhas.join('\n');
}

function LinhaInformacao({
  rotulo,
  valor,
  ultimo,
}: {
  rotulo: string;
  valor: string;
  ultimo?: boolean;
}) {
  const { cores } = useTema();
  return (
    <View
      style={[
        estilos.linhaInfo,
        !ultimo && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: cores.divisor },
      ]}
    >
      <Texto variante="pequeno" cor="suave">
        {rotulo}
      </Texto>
      <Texto variante="corpo" style={estilos.valorInfo}>
        {valor}
      </Texto>
    </View>
  );
}

/**
 * Painel "Sobre o Overtraining Desktop e Diagnóstico".
 * Exibe metadados do ambiente desktop, controles de inicialização e privacidade
 * (computador compartilhado), verificação de atualizações e cópia de diagnóstico sanitizado.
 */
export function TelaSobreEDiagnostico({
  visivel,
  aoFechar,
  versaoAppPadrao = '0.1.0',
  canalAtualizacao,
  estadoSync,
  verificarAtualizacaoGatilho = 0,
  aoVerificarAtualizacoes,
  aoAlterarInicioAutomatico,
  aoAlterarComputadorCompartilhado,
}: TelaSobreEDiagnosticoProps) {
  const { cores, bordas } = useTema();
  const [info, setInfo] = useState<InfoAmbienteDesktop>({
    versaoApp: versaoAppPadrao,
    sistemaOperacional: sistemaDesktop(),
    arquitetura: 'desconhecida',
    ambiente: 'producao',
    urlApi: '',
    emDesenvolvimento: false,
  });
  const [inicioAutomatico, setInicioAutomatico] = useState(false);
  const [computadorCompartilhado, setComputadorCompartilhado] = useState(false);
  const [avisoPrivacidade, setAvisoPrivacidade] = useState<string | null>(null);
  const [verificandoAtualizacao, setVerificandoAtualizacao] = useState(false);
  const [instalandoAtualizacao, setInstalandoAtualizacao] = useState(false);
  const [atualizacaoDisponivel, setAtualizacaoDisponivel] = useState<{
    disponivel: boolean;
    versao?: string;
  } | null>(null);
  const [mensagemAtualizacao, setMensagemAtualizacao] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const timerCopiadoRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerCopiadoRef.current !== null) {
        clearTimeout(timerCopiadoRef.current);
        timerCopiadoRef.current = null;
      }
    };
  }, []);

  useTeclado(visivel, (evento) => {
    if (evento.key === 'Escape') {
      aoFechar();
      return true;
    }
    return undefined;
  });

  useEffect(() => {
    if (!visivel) return;
    let ativo = true;

    AsyncStorage.getItem(CHAVE_COMPUTADOR_COMPARTILHADO)
      .then((valor) => {
        if (ativo && valor !== null) {
          setComputadorCompartilhado(valor === 'true');
        }
      })
      .catch(() => undefined);

    if (ehDesktop()) {
      invocarComandoDesktop<InfoAmbienteDesktop>('obter_info_ambiente')
        .then((dados) => {
          if (ativo && dados) {
            setInfo(dados);
          }
        })
        .catch(() => undefined);

      invocarComandoDesktop<boolean>('plugin:autostart|is_enabled')
        .then((habilitado) => {
          if (ativo) {
            setInicioAutomatico(Boolean(habilitado));
          }
        })
        .catch(() => undefined);
    }

    return () => {
      ativo = false;
    };
  }, [visivel]);

  const canalEfetivo: CanalAtualizacaoDesktop =
    canalAtualizacao ??
    (info.ambiente === 'dev' ? 'dev' : info.ambiente === 'piloto' ? 'piloto' : 'estavel');

  const alternarInicioAutomatico = useCallback(
    async (novoValor: boolean) => {
      setInicioAutomatico(novoValor);
      try {
        if (aoAlterarInicioAutomatico) {
          await aoAlterarInicioAutomatico(novoValor);
        } else if (ehDesktop()) {
          await invocarComandoDesktop(
            novoValor ? 'plugin:autostart|enable' : 'plugin:autostart|disable',
          );
        }
      } catch {
        setInicioAutomatico(!novoValor);
      }
    },
    [aoAlterarInicioAutomatico],
  );

  const alternarComputadorCompartilhado = useCallback(
    async (novoValor: boolean) => {
      setComputadorCompartilhado(novoValor);
      setAvisoPrivacidade(null);
      try {
        await AsyncStorage.setItem(CHAVE_COMPUTADOR_COMPARTILHADO, novoValor ? 'true' : 'false');
        await aoAlterarComputadorCompartilhado?.(novoValor);
        if (novoValor) {
          setAvisoPrivacidade(
            'Modo computador compartilhado aplicado imediatamente: os dados locais deste computador foram removidos do disco.',
          );
        }
      } catch {
        setComputadorCompartilhado(!novoValor);
        setAvisoPrivacidade(
          'Não foi possível atualizar o modo computador compartilhado agora. Tente novamente.',
        );
      }
    },
    [aoAlterarComputadorCompartilhado],
  );

  const verificarAtualizacoes = useCallback(async () => {
    setVerificandoAtualizacao(true);
    setMensagemAtualizacao(null);
    setAtualizacaoDisponivel(null);
    try {
      if (aoVerificarAtualizacoes) {
        const retorno = await aoVerificarAtualizacoes();
        setMensagemAtualizacao(
          typeof retorno === 'string' && retorno.trim().length > 0
            ? retorno
            : 'Você já está usando a versão mais recente.',
        );
      } else if (ehDesktop()) {
        const resultado = await invocarComandoDesktop<{ disponivel?: boolean; versao?: string }>(
          'verificar_atualizacoes',
        );
        if (resultado?.disponivel) {
          setAtualizacaoDisponivel({ disponivel: true, versao: resultado.versao });
          setMensagemAtualizacao(
            resultado.versao
              ? `Nova versão disponível: ${resultado.versao}.`
              : 'Nova versão disponível para instalação.',
          );
        } else {
          setMensagemAtualizacao('Você já está usando a versão mais recente.');
        }
      } else {
        setMensagemAtualizacao('Verificação de atualizações disponível apenas no aplicativo desktop.');
      }
    } catch {
      setMensagemAtualizacao('Não foi possível verificar atualizações agora. Tente novamente mais tarde.');
    } finally {
      setVerificandoAtualizacao(false);
    }
  }, [aoVerificarAtualizacoes]);

  const instalarAtualizacao = useCallback(async () => {
    if (!ehDesktop()) return;
    setInstalandoAtualizacao(true);
    setMensagemAtualizacao('Baixando e instalando atualização…');
    try {
      await invocarComandoDesktop('atualizacao_aplicar');
      setAtualizacaoDisponivel(null);
      setMensagemAtualizacao(
        'Atualização instalada. O aplicativo será reiniciado automaticamente.',
      );
    } catch {
      setMensagemAtualizacao(
        'Não foi possível baixar ou instalar a atualização agora. Tente novamente mais tarde.',
      );
    } finally {
      setInstalandoAtualizacao(false);
    }
  }, []);

  useEffect(() => {
    if (!visivel || verificarAtualizacaoGatilho <= 0) return;
    let cancelado = false;
    void Promise.resolve().then(() => {
      if (!cancelado) {
        void verificarAtualizacoes();
      }
    });
    return () => {
      cancelado = true;
    };
  }, [visivel, verificarAtualizacaoGatilho, verificarAtualizacoes]);

  const copiarDiagnostico = useCallback(async () => {
    const resumo = gerarResumoDiagnosticoSanitizado({
      versaoApp: info.versaoApp,
      ambiente: info.ambiente,
      sistemaOperacional: info.sistemaOperacional,
      arquitetura: info.arquitetura,
      canalAtualizacao: canalEfetivo,
      computadorCompartilhado,
      inicioAutomatico,
      estadoSync,
    });

    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(resumo);
      } else {
        await Clipboard.setStringAsync(resumo);
      }
      if (timerCopiadoRef.current !== null) {
        clearTimeout(timerCopiadoRef.current);
      }
      setCopiado(true);
      timerCopiadoRef.current = setTimeout(() => {
        timerCopiadoRef.current = null;
        setCopiado(false);
      }, 2500);
    } catch {
      setCopiado(false);
    }
  }, [canalEfetivo, computadorCompartilhado, estadoSync, info, inicioAutomatico]);

  return (
    <Folha
      visivel={visivel}
      titulo="Sobre o Overtraining Desktop"
      aoFechar={aoFechar}
      largura={LARGURA_FOLHA_LARGA}
    >
      <View style={estilos.container}>
        {/* Bloco de identificação e ambiente */}
        <View
          style={[
            estilos.cartao,
            {
              backgroundColor: cores.superficie,
              borderColor: cores.divisor,
              borderWidth: bordas.bloco,
            },
          ]}
        >
          <View style={[estilos.cabecalhoCartao, { borderBottomColor: cores.divisor }]}>
            <Laptop size={16} color={cores.texto} strokeWidth={1.8} />
            <Texto variante="corpo" style={estilos.tituloCartao}>
              Informações do aplicativo
            </Texto>
          </View>
          <LinhaInformacao rotulo="Versão" valor={info.versaoApp} />
          <LinhaInformacao rotulo="Ambiente" valor={ROTULO_AMBIENTE[info.ambiente]} />
          <LinhaInformacao
            rotulo="Sistema operacional"
            valor={`${info.sistemaOperacional} (${info.arquitetura})`}
          />
          <LinhaInformacao rotulo="Canal de atualização" valor={ROTULO_CANAL[canalEfetivo]} ultimo />
        </View>

        {/* Atualizações */}
        <View
          style={[
            estilos.cartao,
            estilos.cartaoPadding,
            {
              backgroundColor: cores.superficie,
              borderColor: cores.divisor,
              borderWidth: bordas.bloco,
            },
          ]}
        >
          <View style={estilos.linhaAcao}>
            <View style={estilos.textoFlex}>
              <Texto variante="corpo" style={estilos.tituloCartao}>
                Atualizações do desktop
              </Texto>
              <Texto variante="pequeno" cor="suave" testID="sobre-mensagem-atualizacao">
                {mensagemAtualizacao ?? 'Confira se há uma versão mais nova assinada para o seu computador.'}
              </Texto>
            </View>
            <View style={estilos.acoesAtualizacao}>
              {atualizacaoDisponivel?.disponivel ? (
                <Botao
                  rotulo={
                    instalandoAtualizacao
                      ? 'Instalando atualização…'
                      : 'Baixar e instalar atualização'
                  }
                  tipo="acao"
                  tamanho="pequeno"
                  carregando={instalandoAtualizacao}
                  desabilitado={verificandoAtualizacao || instalandoAtualizacao}
                  aoTocar={() => {
                    void instalarAtualizacao();
                  }}
                  testID="sobre-instalar-atualizacao"
                />
              ) : null}
              <Botao
                rotulo="Verificar atualizações"
                tipo="secundario"
                tamanho="pequeno"
                Icone={RefreshCw}
                carregando={verificandoAtualizacao}
                desabilitado={instalandoAtualizacao}
                aoTocar={() => {
                  void verificarAtualizacoes();
                }}
                testID="sobre-verificar-atualizacoes"
              />
            </View>
          </View>
        </View>

        {/* Preferências do computador */}
        <View
          style={[
            estilos.cartao,
            {
              backgroundColor: cores.superficie,
              borderColor: cores.divisor,
              borderWidth: bordas.bloco,
            },
          ]}
        >
          <View style={[estilos.cabecalhoCartao, { borderBottomColor: cores.divisor }]}>
            <ShieldCheck size={16} color={cores.texto} strokeWidth={1.8} />
            <Texto variante="corpo" style={estilos.tituloCartao}>
              Preferências deste computador
            </Texto>
          </View>

          <View
            style={[
              estilos.linhaToggle,
              { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: cores.divisor },
            ]}
          >
            <View style={estilos.textoFlex}>
              <Texto variante="corpo" style={estilos.rotuloToggle}>
                Iniciar com o sistema
              </Texto>
              <Texto variante="pequeno" cor="suave">
                Abrir o Overtraining automaticamente ao ligar o computador.
              </Texto>
            </View>
            <Switch
              checked={inicioAutomatico}
              onCheckedChange={(valor) => {
                void alternarInicioAutomatico(valor);
              }}
              accessibilityLabel="Iniciar com o sistema"
              testID="toggle-inicio-automatico"
            />
          </View>

          <View style={estilos.linhaToggle}>
            <View style={estilos.textoFlex}>
              <Texto variante="corpo" style={estilos.rotuloToggle}>
                Computador compartilhado
              </Texto>
              <Texto variante="pequeno" cor="suave">
                Desativa o cache privado offline neste computador para proteger dados de alunos.
              </Texto>
              {avisoPrivacidade ? (
                <Texto
                  variante="pequeno"
                  cor="suave"
                  testID="sobre-aviso-computador-compartilhado"
                  style={estilos.avisoPrivacidade}
                >
                  {avisoPrivacidade}
                </Texto>
              ) : null}
            </View>
            <Switch
              checked={computadorCompartilhado}
              onCheckedChange={(valor) => {
                void alternarComputadorCompartilhado(valor);
              }}
              accessibilityLabel="Computador compartilhado (desativar cache privado offline)"
              testID="toggle-computador-compartilhado"
            />
          </View>
        </View>

        {/* Diagnóstico sanitizado */}
        <View
          style={[
            estilos.cartao,
            estilos.cartaoPadding,
            {
              backgroundColor: cores.superficie,
              borderColor: cores.divisor,
              borderWidth: bordas.bloco,
            },
          ]}
        >
          <View style={estilos.linhaAcao}>
            <View style={estilos.textoFlex}>
              <Texto variante="corpo" style={estilos.tituloCartao}>
                Diagnóstico sanitizado
              </Texto>
              <Texto variante="pequeno" cor="suave">
                Inclui apenas versão, sistema e estado técnico. Sem tokens, e-mails, nomes de alunos ou caminhos pessoais.
              </Texto>
            </View>
            <Botao
              rotulo={copiado ? 'Diagnóstico copiado' : 'Copiar diagnóstico'}
              tipo={copiado ? 'acao' : 'secundario'}
              tamanho="pequeno"
              Icone={copiado ? Check : Copy}
              aoTocar={() => {
                void copiarDiagnostico();
              }}
              testID="sobre-copiar-diagnostico"
            />
          </View>
        </View>
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  container: {
    gap: espaco(2),
  },
  cartao: {
    borderRadius: RAIO_CONTROLE,
    overflow: 'hidden',
  },
  cartaoPadding: {
    padding: espaco(2),
  },
  cabecalhoCartao: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco(1),
    paddingHorizontal: espaco(2),
    paddingVertical: espaco(1.25),
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tituloCartao: {
    fontFamily: fontes.semi,
  },
  linhaInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: espaco(2),
    paddingVertical: espaco(1.25),
    gap: espaco(2),
  },
  valorInfo: {
    fontFamily: fontes.mono,
    fontSize: 13,
  },
  linhaAcao: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: espaco(2),
    flexWrap: 'wrap',
  },
  linhaToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: espaco(2),
    paddingHorizontal: espaco(2),
    paddingVertical: espaco(1.25),
  },
  textoFlex: {
    flex: 1,
    gap: 2,
  },
  rotuloToggle: {
    fontFamily: fontes.medio,
  },
  acoesAtualizacao: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco(1),
    flexWrap: 'wrap',
  },
  avisoPrivacidade: {
    marginTop: 4,
    fontFamily: fontes.medio,
  },
});
