import { AlertTriangle, CheckCircle2, CloudOff, RefreshCw, Trash2 } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  listarFilaDesktop,
  type EstadoItemFilaDesktop,
  type ItemFilaDesktop,
  type ResumoFilaDesktop,
} from '../offline/repositorioDesktop';
import { useTema } from '../tema/TemaProvider';
import { espaco, fontes, LARGURA_FOLHA_LARGA, RAIO_CONTROLE } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { Folha } from '../ui/Folha';
import { Texto } from '../ui/Texto';
import { useTeclado } from '../ui/usoWeb';
import {
  descartarItemFilaDesktop,
  estaOnlineNavegador,
  sincronizarFilaDesktop,
} from './sincronizadorDesktop';

export interface PainelConflitosSyncProps {
  visivel: boolean;
  aoFechar: () => void;
  aoAtualizarResumo?: (resumo: ResumoFilaDesktop) => void;
}

/**
 * Converte a rota da API em um rótulo genérico seguro, sem jamais expor
 * identificadores de alunos, payloads clínicos ou parâmetros de consulta.
 */
function descreverRotaGenerica(caminhoApi: string, metodo: string): string {
  const caminhoLimpo = caminhoApi.split('?')[0]?.toLowerCase() ?? '';
  const acao =
    metodo.toUpperCase() === 'DELETE'
      ? 'Remoção'
      : metodo.toUpperCase() === 'POST'
        ? 'Envio'
        : 'Atualização';

  if (caminhoLimpo.includes('/planos')) return `${acao} de plano`;
  if (caminhoLimpo.includes('/treinos') || caminhoLimpo.includes('/sessao') || caminhoLimpo.includes('/sessoes')) {
    return `${acao} de treino`;
  }
  if (caminhoLimpo.includes('/dietas') || caminhoLimpo.includes('/dieta')) {
    return `${acao} de dieta`;
  }
  if (caminhoLimpo.includes('/mobilidade')) return `${acao} de mobilidade`;
  if (caminhoLimpo.includes('/agenda')) return `${acao} na agenda`;
  if (caminhoLimpo.includes('/biblioteca')) return `${acao} na biblioteca`;
  if (caminhoLimpo.includes('/alunos') || caminhoLimpo.includes('/ficha')) {
    return `${acao} em ficha`;
  }
  if (caminhoLimpo.includes('/financeiro') || caminhoLimpo.includes('/cobrancas')) {
    return `${acao} financeira`;
  }
  return `${acao} local`;
}

function formatarDataHora(timestampSegundos: number): string {
  if (!Number.isFinite(timestampSegundos) || timestampSegundos <= 0) {
    return 'Data indisponível';
  }
  const ms = timestampSegundos < 1_000_000_000_000 ? timestampSegundos * 1000 : timestampSegundos;
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toISOString();
  }
}

function obterRotuloEstadoItem(
  estado: EstadoItemFilaDesktop,
  cores: ReturnType<typeof useTema>['cores'],
): { rotulo: string; cor: string; fundo: string } {
  switch (estado) {
    case 'conflito':
      return {
        rotulo: 'Precisa de revisão',
        cor: cores.perigo,
        fundo: cores.perigoSuave,
      };
    case 'sincronizando':
      return {
        rotulo: 'Sincronizando',
        cor: cores.informacao,
        fundo: cores.informacaoSuave,
      };
    case 'erro':
      return {
        rotulo: 'Aguardando nova tentativa',
        cor: cores.atencao,
        fundo: cores.atencaoSuave,
      };
    case 'pendente':
    default:
      return {
        rotulo: 'Salvo neste computador',
        cor: cores.atencao,
        fundo: cores.atencaoSuave,
      };
  }
}

/**
 * Painel modal de pendências e conflitos de sincronização do Overtraining Desktop.
 * Exibe somente metadados sanitizados (tipo genérico, data/hora, estado e erro sanitizado),
 * nunca payloads clínicos sensíveis, e usa confirmação na tela para descarte local.
 */
export function PainelConflitosSync({
  visivel,
  aoFechar,
  aoAtualizarResumo,
}: PainelConflitosSyncProps) {
  const { cores, bordas } = useTema();
  const [itens, setItens] = useState<ItemFilaDesktop[]>([]);
  const [carregandoLista, setCarregandoLista] = useState(false);
  const [sincronizandoAgora, setSincronizandoAgora] = useState(false);
  const [confirmandoDescarteId, setConfirmandoDescarteId] = useState<string | null>(null);
  const [descartandoId, setDescartandoId] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const fecharPainel = useCallback(() => {
    setConfirmandoDescarteId(null);
    setAviso(null);
    aoFechar();
  }, [aoFechar]);

  useTeclado(visivel, (evento) => {
    if (evento.key === 'Escape') {
      if (confirmandoDescarteId) {
        setConfirmandoDescarteId(null);
      } else {
        fecharPainel();
      }
      return true;
    }
    return undefined;
  });

  useEffect(() => {
    if (!visivel) {
      return undefined;
    }
    let ativo = true;
    void Promise.resolve()
      .then(() => {
        if (ativo) {
          setCarregandoLista(true);
        }
        return listarFilaDesktop();
      })
      .then((lista) => {
        if (ativo) {
          setItens(lista);
        }
      })
      .catch(() => {
        if (ativo) {
          setAviso('Não foi possível consultar a fila local neste momento.');
        }
      })
      .finally(() => {
        if (ativo) {
          setCarregandoLista(false);
        }
      });

    return () => {
      ativo = false;
    };
  }, [visivel]);

  const tentarSincronizarAgora = useCallback(async () => {
    setAviso(null);
    if (!estaOnlineNavegador()) {
      setAviso('Sem conexão com a internet. As alterações continuam salvas neste computador.');
      return;
    }

    setSincronizandoAgora(true);
    try {
      const resumo = await sincronizarFilaDesktop();
      if (resumo) {
        aoAtualizarResumo?.(resumo);
      }
      const atualizados = await listarFilaDesktop().catch(() => []);
      setItens(atualizados);

      if (resumo && resumo.conflitos > 0) {
        setAviso('Ainda há alterações em conflito que precisam de revisão manual.');
      } else if (resumo && (resumo.pendentes > 0 || resumo.erros > 0)) {
        setAviso('Não foi possível confirmar todas as alterações com o servidor. Elas seguem salvas localmente.');
      } else if (atualizados.length === 0) {
        setAviso('Todas as alterações pendentes foram sincronizadas com sucesso.');
      }
    } catch {
      setAviso('Falha ao tentar sincronizar agora. Tente novamente em instantes.');
    } finally {
      setSincronizandoAgora(false);
    }
  }, [aoAtualizarResumo]);

  const confirmarDescarte = useCallback(
    async (item: ItemFilaDesktop) => {
      setAviso(null);
      setDescartandoId(item.id);
      try {
        const resumo = await descartarItemFilaDesktop(item);
        aoAtualizarResumo?.(resumo);
        setConfirmandoDescarteId(null);
        const atualizados = await listarFilaDesktop().catch(() => []);
        setItens(atualizados);
        setAviso('Alteração local descartada.');
      } catch {
        setAviso('Não foi possível descartar este item local. Tente novamente.');
      } finally {
        setDescartandoId(null);
      }
    },
    [aoAtualizarResumo],
  );

  const temPendentesOuErros = itens.some(
    (item) => item.estado === 'pendente' || item.estado === 'erro',
  );

  return (
    <Folha
      visivel={visivel}
      titulo="Sincronização e pendências locais"
      aoFechar={fecharPainel}
      largura={LARGURA_FOLHA_LARGA}
    >
      <View style={estilos.container} testID="painel-conflitos-sync">
        <View
          style={[
            estilos.cabecalhoAcao,
            {
              backgroundColor: cores.superficie,
              borderColor: cores.divisor,
              borderWidth: bordas.bloco,
            },
          ]}
        >
          <View style={estilos.textoFlex}>
            <Texto variante="corpo" style={estilos.tituloBloco}>
              Fila local deste computador
            </Texto>
            <Texto variante="pequeno" cor="suave">
              Alterações salvas localmente só aparecem como sincronizadas após confirmação do servidor.
              Conflitos nunca sobrescrevem dados automaticamente.
            </Texto>
          </View>
          <Botao
            rotulo="Tentar sincronizar agora"
            tipo="acao"
            tamanho="pequeno"
            Icone={RefreshCw}
            carregando={sincronizandoAgora}
            desabilitado={carregandoLista || !temPendentesOuErros}
            motivo={!temPendentesOuErros ? 'Não há itens aguardando envio automático.' : undefined}
            aoTocar={() => {
              void tentarSincronizarAgora();
            }}
            testID="painel-sync-tentar-agora"
          />
        </View>

        {aviso ? (
          <View
            style={[
              estilos.bannerAviso,
              {
                backgroundColor: cores.superficie2,
                borderColor: cores.divisor,
                borderWidth: bordas.bloco,
              },
            ]}
            testID="painel-sync-aviso"
          >
            <Texto variante="pequeno">{aviso}</Texto>
          </View>
        ) : null}

        {carregandoLista ? (
          <View style={estilos.estadoVazio}>
            <Texto variante="pequeno" cor="suave">
              Consultando fila local...
            </Texto>
          </View>
        ) : itens.length === 0 ? (
          <View
            style={[
              estilos.estadoVazio,
              {
                backgroundColor: cores.superficie,
                borderColor: cores.divisor,
                borderWidth: bordas.bloco,
              },
            ]}
            testID="painel-sync-vazio"
          >
            <CheckCircle2 size={22} color={cores.sucesso} strokeWidth={1.8} />
            <Texto variante="corpo" style={estilos.tituloBloco}>
              Tudo sincronizado
            </Texto>
            <Texto variante="pequeno" cor="suave" style={estilos.textoCentro}>
              Não há alterações pendentes nem conflitos salvos neste computador.
            </Texto>
          </View>
        ) : (
          <View style={estilos.lista}>
            {itens.map((item) => {
              const badge = obterRotuloEstadoItem(item.estado, cores);
              const confirmando = confirmandoDescarteId === item.id;
              const descartando = descartandoId === item.id;
              const ehConflito = item.estado === 'conflito';

              return (
                <View
                  key={item.id}
                  testID={`painel-sync-item-${item.id}`}
                  style={[
                    estilos.cartaoItem,
                    {
                      backgroundColor: cores.superficie,
                      borderColor: ehConflito ? cores.perigo : cores.divisor,
                      borderWidth: bordas.bloco,
                    },
                  ]}
                >
                  <View style={estilos.linhaTopoItem}>
                    <View style={estilos.tituloItemWrap}>
                      {ehConflito ? (
                        <AlertTriangle size={15} color={cores.perigo} strokeWidth={2} />
                      ) : (
                        <CloudOff size={15} color={cores.atencao} strokeWidth={2} />
                      )}
                      <Texto variante="corpo" style={estilos.tituloItem}>
                        {descreverRotaGenerica(item.caminhoApi, item.metodo)}
                      </Texto>
                    </View>

                    <View style={[estilos.badge, { backgroundColor: badge.fundo }]}>
                      <Texto style={[estilos.badgeTexto, { color: badge.cor }]}>
                        {badge.rotulo}
                      </Texto>
                    </View>
                  </View>

                  <View style={estilos.metadadosItem}>
                    <Texto variante="pequeno" cor="suave">
                      Atualizado em {formatarDataHora(item.atualizadoEm)}
                    </Texto>
                    {item.tentativas > 0 ? (
                      <Texto variante="pequeno" cor="suave">
                        {item.tentativas === 1
                          ? '1 tentativa realizada'
                          : `${item.tentativas} tentativas realizadas`}
                      </Texto>
                    ) : null}
                  </View>

                  {item.erroSanitizado ? (
                    <View
                      style={[
                        estilos.caixaErro,
                        { backgroundColor: cores.superficie2, borderColor: cores.divisor },
                      ]}
                    >
                      <Texto variante="pequeno" cor="suave">
                        {item.erroSanitizado}
                      </Texto>
                    </View>
                  ) : null}

                  {confirmando ? (
                    <View
                      testID={`painel-sync-confirmar-descarte-${item.id}`}
                      style={[
                        estilos.painelConfirmacao,
                        {
                          backgroundColor: cores.perigoSuave,
                          borderColor: cores.perigo,
                        },
                      ]}
                    >
                      <Texto variante="pequeno" style={[estilos.textoConfirmacao, { color: cores.perigo }]}>
                        Descartar este item local? As alterações não enviadas serão removidas deste computador e não poderão ser recuperadas.
                      </Texto>
                      <View style={estilos.linhaBotoes}>
                        <Botao
                          rotulo="Cancelar"
                          tipo="secundario"
                          tamanho="pequeno"
                          desabilitado={descartando}
                          aoTocar={() => setConfirmandoDescarteId(null)}
                          testID={`painel-sync-cancelar-descarte-${item.id}`}
                        />
                        <Botao
                          rotulo="Confirmar descarte"
                          tipo="perigo"
                          tamanho="pequeno"
                          Icone={Trash2}
                          carregando={descartando}
                          aoTocar={() => {
                            void confirmarDescarte(item);
                          }}
                          testID={`painel-sync-executar-descarte-${item.id}`}
                        />
                      </View>
                    </View>
                  ) : (
                    <View style={estilos.linhaBotoes}>
                      <Botao
                        rotulo="Descartar item local"
                        tipo="perigo"
                        tamanho="pequeno"
                        Icone={Trash2}
                        desabilitado={sincronizandoAgora || descartandoId !== null}
                        aoTocar={() => setConfirmandoDescarteId(item.id)}
                        testID={`painel-sync-descartar-${item.id}`}
                      />
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        )}
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  container: {
    gap: espaco(2),
  },
  cabecalhoAcao: {
    padding: espaco(2),
    borderRadius: RAIO_CONTROLE,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: espaco(2),
    flexWrap: 'wrap',
  },
  textoFlex: {
    flex: 1,
    gap: 4,
    minWidth: 220,
  },
  tituloBloco: {
    fontFamily: fontes.semi,
  },
  bannerAviso: {
    paddingHorizontal: espaco(1.75),
    paddingVertical: espaco(1.25),
    borderRadius: RAIO_CONTROLE,
  },
  estadoVazio: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: espaco(4),
    paddingHorizontal: espaco(2),
    borderRadius: RAIO_CONTROLE,
    gap: espaco(1),
  },
  textoCentro: {
    textAlign: 'center',
  },
  lista: {
    gap: espaco(1.5),
  },
  cartaoItem: {
    padding: espaco(1.75),
    borderRadius: RAIO_CONTROLE,
    gap: espaco(1.25),
  },
  linhaTopoItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: espaco(1.5),
    flexWrap: 'wrap',
  },
  tituloItemWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco(1),
    flexShrink: 1,
  },
  tituloItem: {
    fontFamily: fontes.semi,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  badgeTexto: {
    fontFamily: fontes.semi,
    fontSize: 11,
    lineHeight: 14,
  },
  metadadosItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: espaco(1),
    flexWrap: 'wrap',
  },
  caixaErro: {
    paddingHorizontal: espaco(1.5),
    paddingVertical: espaco(1),
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
  },
  painelConfirmacao: {
    padding: espaco(1.5),
    borderRadius: 8,
    borderWidth: 1,
    gap: espaco(1.25),
  },
  textoConfirmacao: {
    fontFamily: fontes.medio,
  },
  linhaBotoes: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: espaco(1),
    flexWrap: 'wrap',
  },
});
