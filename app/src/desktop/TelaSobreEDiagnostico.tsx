import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Clipboard from 'expo-clipboard';
import { Check, CircleArrowUp, Copy, Laptop, RefreshCw, ShieldCheck, TriangleAlert } from 'lucide-react-native';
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
import { BarraProgresso } from '../ui/BarraProgresso';
import { Botao } from '../ui/Botao';
import { Folha } from '../ui/Folha';
import { PainelConfirmacao } from '../ui/PainelConfirmacao';
import { Texto } from '../ui/Texto';
import { TextoFormatado } from '../ui/TextoFormatado';
import {
  definirCanal,
  definirInstalarAoSair,
  instalarAgora,
  procurarAtualizacao,
  temVersaoPronta,
  textoDaFalha,
  textoDaSituacao,
  textoDoDownload,
  useAtualizacaoDesktop,
  type CanalAtualizacao,
} from './estadoDaAtualizacao';
import type { EstadoSincronizacaoDesktop } from './BarraDeEstadoDesktop';

export const CHAVE_COMPUTADOR_COMPARTILHADO = 'overtraining:desktop:computador_compartilhado';

export interface DadosDiagnosticoSanitizado {
  versaoApp: string;
  ambiente: AmbienteExecucaoDesktop;
  sistemaOperacional: string;
  arquitetura: string;
  canalAtualizacao: CanalAtualizacao;
  computadorCompartilhado: boolean;
  inicioAutomatico: boolean;
  estadoSync?: EstadoSincronizacaoDesktop;
  geradoEmIso?: string;
}

export interface TelaSobreEDiagnosticoProps {
  visivel: boolean;
  aoFechar: () => void;
  versaoAppPadrao?: string;
  estadoSync?: EstadoSincronizacaoDesktop;
  /** Incrementado para disparar automaticamente a verificação de atualização ao abrir. */
  verificarAtualizacaoGatilho?: number;
  aoAlterarInicioAutomatico?: (ativo: boolean) => Promise<void> | void;
  aoAlterarComputadorCompartilhado?: (ativo: boolean) => Promise<void> | void;
}

const ROTULO_AMBIENTE: Record<AmbienteExecucaoDesktop, string> = {
  producao: 'Produção',
  piloto: 'Piloto',
  dev: 'Desenvolvimento',
};

const ROTULO_CANAL: Record<CanalAtualizacao, string> = {
  estavel: 'Estável',
  piloto: 'Piloto (versões de teste)',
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

function FalhaAoGuardar() {
  const { cores } = useTema();
  return (
    <Texto variante="pequeno" cor={cores.perigo} role="alert">
      Não deu para guardar a escolha neste computador. Tente de novo.
    </Texto>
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
  estadoSync,
  verificarAtualizacaoGatilho = 0,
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
  const atualizacao = useAtualizacaoDesktop();
  const [confirmandoPiloto, setConfirmandoPiloto] = useState(false);
  const [preferenciaQueFalhou, setPreferenciaQueFalhou] = useState<'saida' | 'canal' | null>(null);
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

  const { estado } = atualizacao;
  const canal = estado?.canal ?? 'estavel';
  const emInstalacao = estado?.fase === 'preparando' || estado?.fase === 'instalando';
  const ocupada = atualizacao.procurando || estado?.fase === 'verificando' || estado?.fase === 'baixando';
  const falha = textoDaFalha(atualizacao);

  const guardarPreferencia = (qual: 'saida' | 'canal', gravacao: Promise<void>) => {
    setPreferenciaQueFalhou(null);
    void gravacao.catch(() => setPreferenciaQueFalhou(qual));
  };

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

  useEffect(() => {
    if (!visivel || verificarAtualizacaoGatilho <= 0) return;
    void procurarAtualizacao();
  }, [visivel, verificarAtualizacaoGatilho]);

  const copiarDiagnostico = useCallback(async () => {
    const resumo = gerarResumoDiagnosticoSanitizado({
      versaoApp: info.versaoApp,
      ambiente: info.ambiente,
      sistemaOperacional: info.sistemaOperacional,
      arquitetura: info.arquitetura,
      canalAtualizacao: canal,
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
  }, [canal, computadorCompartilhado, estadoSync, info, inicioAutomatico]);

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
          <LinhaInformacao rotulo="Canal de atualização" valor={ROTULO_CANAL[canal]} ultimo />
        </View>

        {/* Atualizações */}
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
            <CircleArrowUp size={16} color={cores.texto} strokeWidth={1.8} />
            <Texto variante="corpo" style={estilos.tituloCartao}>
              Atualizações
            </Texto>
          </View>

          <View style={estilos.situacao}>
            <View style={estilos.linhaAcao}>
              <View style={[estilos.textoFlex, estilos.textoDaSituacao]} role="status" aria-live={estado?.fase === 'baixando' ? 'off' : 'polite'}>
                <Texto variante="corpo" testID="sobre-mensagem-atualizacao">
                  {ehDesktop()
                    ? textoDaSituacao(atualizacao)
                    : 'As atualizações automáticas só existem no aplicativo desktop.'}
                </Texto>
                {falha ? (
                  <View style={estilos.falha}>
                    <TriangleAlert size={16} color={cores.atencao} strokeWidth={2} aria-hidden />
                    <Texto variante="pequeno" cor={cores.texto} style={estilos.textoFlex} testID="sobre-falha-atualizacao">
                      {falha}
                    </Texto>
                  </View>
                ) : null}
                {estado?.versaoMinima ? (
                  <Texto variante="pequeno" cor={cores.texto}>
                    {`A versão ${estado.versaoAtual} ficou antiga demais. Atualize para a ${estado.versaoMinima} ou mais nova.`}
                  </Texto>
                ) : null}
              </View>
              {atualizacao.principal && temVersaoPronta(estado) ? (
                <Botao
                  rotulo="Reiniciar e atualizar"
                  tamanho="pequeno"
                  aoTocar={() => void instalarAgora()}
                  testID="sobre-instalar-atualizacao"
                />
              ) : atualizacao.principal ? (
                <Botao
                  rotulo="Procurar atualização"
                  tipo="secundario"
                  tamanho="pequeno"
                  Icone={RefreshCw}
                  carregando={ocupada}
                  aoTocar={() => void procurarAtualizacao()}
                  testID="sobre-verificar-atualizacoes"
                />
              ) : null}
            </View>
            {estado?.fase === 'baixando' && estado.progresso?.total ? (
              <BarraProgresso
                feitas={estado.progresso.baixado}
                total={estado.progresso.total}
                cor={cores.informacao}
                rotulo="Download da atualização"
                valorEmTexto={textoDoDownload(estado)}
              />
            ) : null}
            {estado?.notas ? (
              <View style={estilos.novidades} testID="sobre-novidades">
                <Texto variante="rotulo" cor={cores.texto} nivel={3}>
                  {`Novidades da versão ${estado.novaVersao ?? 'nova'}`}
                </Texto>
                <TextoFormatado texto={estado.notas} variante="suave" />
              </View>
            ) : null}
          </View>

          {atualizacao.principal && estado ? (
            <>
              <View style={[estilos.linhaToggle, estilos.comFioEmCima, { borderTopColor: cores.divisor }]}>
                <View style={estilos.textoFlex}>
                  <Texto variante="corpo" style={estilos.rotuloToggle}>
                    Instalar ao sair
                  </Texto>
                  <Texto variante="pequeno" cor="suave">
                    A versão pronta entra quando você usa Sair do Overtraining. Fechar a janela no X só a esconde.
                  </Texto>
                  {preferenciaQueFalhou === 'saida' ? <FalhaAoGuardar /> : null}
                </View>
                <Switch
                  checked={estado.instalarAoSair}
                  onCheckedChange={(ligado) => guardarPreferencia('saida', definirInstalarAoSair(ligado))}
                  accessibilityLabel="Instalar ao sair"
                  testID="toggle-instalar-ao-sair"
                />
              </View>
              <View style={[estilos.linhaToggle, estilos.comFioEmCima, { borderTopColor: cores.divisor }]}>
                <View style={estilos.textoFlex}>
                  <Texto variante="corpo" style={estilos.rotuloToggle}>
                    Receber versões de teste
                  </Texto>
                  <Texto variante="pequeno" cor="suave">
                    Canal piloto: as novidades chegam antes de serem liberadas para todos.
                  </Texto>
                  {preferenciaQueFalhou === 'canal' ? <FalhaAoGuardar /> : null}
                </View>
                <Switch
                  checked={canal === 'piloto'}
                  disabled={emInstalacao}
                  onCheckedChange={(ligado) =>
                    ligado ? setConfirmandoPiloto(true) : guardarPreferencia('canal', definirCanal('estavel'))
                  }
                  accessibilityLabel="Receber versões de teste (canal piloto)"
                  testID="toggle-canal-piloto"
                />
              </View>
            </>
          ) : null}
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
      <PainelConfirmacao
        visivel={confirmandoPiloto}
        titulo="Receber versões de teste?"
        mensagem="Você recebe as novidades antes de todo mundo, mas elas podem ter falhas. Dá para voltar quando quiser: a versão instalada continua até sair uma estável mais nova."
        rotuloConfirmar="Receber versões de teste"
        aoConfirmar={() => {
          setConfirmandoPiloto(false);
          guardarPreferencia('canal', definirCanal('piloto'));
        }}
        aoCancelar={() => setConfirmandoPiloto(false)}
      />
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
  // No estreito o botão desce em vez de espremer a mensagem.
  textoDaSituacao: { minWidth: 220 },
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
  situacao: {
    padding: espaco(2),
    gap: espaco(1.5),
  },
  falha: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: espaco(1),
    marginTop: espaco(0.5),
  },
  novidades: {
    gap: espaco(0.5),
  },
  comFioEmCima: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  avisoPrivacidade: {
    marginTop: 4,
    fontFamily: fontes.medio,
  },
});
