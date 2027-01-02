import { router, type Href } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { ErroApi } from '../api/cliente';
import { replicarPasta } from '../api/rotas';
import type { PastaResumo } from '../api/tipos';
import { separarAssinatura } from '../dominio/alergenos';
import { corpoDaCopia } from '../dominio/finalizarAoCopiar';
import { ajudaDoIniciar, avisoDaPastaCopiada, comoCopia, motivoParaNaoIniciar, ORIGEM_JA_FINALIZADA, ROTULO_INICIAR, ROTULO_SO_RASCUNHO, textoDosTiposRepetidos, TITULO_NAO_CRIADA } from '../dominio/iniciarAoCopiar';
import { agruparProblemasPorPlano } from '../dominio/publicarPasta';
import { caminhoDaPasta } from '../dominio/caminhoDaPasta';
import { useSessao } from '../sessao/SessaoProvider';
import { useTema } from '../tema/TemaProvider';
import { espaco, RAIO_CONTROLE } from '../tema/tokens';
import { useAviso } from '../ui/Aviso';
import { Botao } from '../ui/Botao';
import { CaixaSelecao } from '../ui/CaixaSelecao';
import { Alerta } from '../ui/Estados';
import { useSaidaGuardada } from '../ui/GuardaDeSaida';
import { InterruptorComMotivo } from '../ui/InterruptorComMotivo';
import { LinhaDeAcoes } from '../ui/LinhaDeAcoes';
import { ListaPorPlano } from './PublicarTudoDaPasta';
import { usePlanosDaPasta } from './usePlanosDaPasta';

interface Dados {
  titulo: string;
  inicio: string | null;
  fim: string | null;
}

interface Props {
  /** Pasta copiada; `null` = nada a copiar (o hook é chamado sempre). */
  origem: PastaResumo | null;
  dados: Dados;
  finalizarOrigem: boolean;
  /** Fecha e relê a lista: depois de copiar e quando a origem já estava finalizada. */
  aoCopiar: () => void;
  /** Erro que não é recusa do "Iniciar": a tela mostra como já mostrava. */
  aoFalhar: (e: unknown) => void;
}

type Recusa = { chave: string; codigo: string; campos: ErroApi['campos'] };

const RECUSAS = ['PLANO_INVALIDO', 'CONFIRMAR_AVISOS', 'PLANOS_PENDENTES_DUPLICADOS'];

/**
 * A cópia da pasta com a opção "Iniciar a pasta nova", igual no "Copiar para outro período" e no "Renovar": envia, avisa
 * (com "Abrir pasta") e devolve o cartão da opção (`opcao`) e o porquê de a pasta não ter sido criada (`resultado`), que
 * vale enquanto o título e as datas forem os da tentativa.
 */
export function useCopiaDaPasta({ origem, dados, finalizarOrigem, aoCopiar, aoFalhar }: Props) {
  const { pode } = useSessao();
  const { cores } = useTema();
  const { avisar } = useAviso();
  const { confirmar } = useSaidaGuardada();
  const [iniciar, setIniciar] = useState(false);
  const [avisarAluno, setAvisarAluno] = useState(true);
  const [recusa, setRecusa] = useState<Recusa | null>(null);
  const [enviando, setEnviando] = useState(false);
  // Toque duplo no mesmo quadro chega antes de o botão mostrar "carregando": a trava é síncrona.
  const trava = useRef(false);
  const { planos } = usePlanosDaPasta(origem?.alunoId ?? '', origem?.id ?? null, 0);
  const motivo = motivoParaNaoIniciar(planos, pode);
  const marcado = !!origem && iniciar && !motivo;
  const chave = JSON.stringify(dados);
  const visivel = marcado && recusa?.chave === chave ? recusa : null;

  // Na folha comprida do celular o resultado nasce abaixo da dobra.
  const refResultado = useRef<View>(null);
  useEffect(() => {
    if (Platform.OS === 'web' && recusa) (refResultado.current as unknown as HTMLElement | null)?.scrollIntoView({ block: 'nearest' });
  }, [recusa]);

  const enviar = ({ soRascunho = false, confirmarAvisos = false } = {}) => {
    if (!origem || trava.current) return;
    trava.current = true;
    setEnviando(true);
    setRecusa(null);
    const inicia = marcado && !soRascunho;
    const copia = corpoDaCopia(dados, origem, finalizarOrigem);
    // "Iniciar mesmo assim" devolve o resumo dos alertas que estão na tela.
    const { assinatura } = separarAssinatura(confirmarAvisos ? visivel?.campos ?? [] : []);
    replicarPasta(origem.id, inicia
      ? { ...copia, iniciar: true, ...(avisarAluno ? {} : { avisarAluno: false }), ...(confirmarAvisos ? { confirmarAvisos: true } : {}), ...(assinatura ? { assinaturaDosAlertas: assinatura } : {}) }
      : copia).then(
      (nova) => {
        trava.current = false;
        setEnviando(false);
        avisar(avisoDaPastaCopiada(nova, inicia, !!copia.finalizarOrigem), 'sucesso',
          { rotulo: 'Abrir pasta', aoTocar: () => confirmar(() => router.dismissTo(caminhoDaPasta(origem.alunoId, nova.id) as Href)) });
        aoCopiar();
      },
      (e: unknown) => {
        trava.current = false;
        setEnviando(false);
        if (e instanceof ErroApi && e.codigo === 'PASTA_JA_FINALIZADA') {
          avisar(ORIGEM_JA_FINALIZADA, 'atencao');
          aoCopiar();
        } else if (e instanceof ErroApi && e.codigo && RECUSAS.includes(e.codigo)) setRecusa({ chave, codigo: e.codigo, campos: e.campos });
        else aoFalhar(e);
      },
    );
  };

  const reiniciar = () => {
    setIniciar(false);
    setAvisarAluno(true);
    setRecusa(null);
  };

  const opcao: ReactNode = origem ? (
    <View style={[estilos.cartao, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
      <CaixaSelecao emCartao={1} rotulo={ROTULO_INICIAR} ajuda={motivo ?? ajudaDoIniciar(dados.inicio)} marcado={marcado} aoMudar={setIniciar} desabilitado={!!motivo} />
      {marcado ? (
        <View style={[estilos.avisar, { borderTopColor: cores.divisor }]}>
          <InterruptorComMotivo rotulo="Avisar o aluno" valor={avisarAluno} aoMudar={setAvisarAluno} />
        </View>
      ) : null}
    </View>
  ) : null;

  const soRascunho = <Botao rotulo={ROTULO_SO_RASCUNHO} tipo="secundario" carregando={enviando} aoTocar={() => enviar({ soRascunho: true })} />;
  const grupos = visivel && planos ? agruparProblemasPorPlano(separarAssinatura(visivel.campos).campos, comoCopia(planos)) : [];
  const resultado: ReactNode = visivel ? (
    <View ref={refResultado} accessibilityLiveRegion="polite">
      {visivel.codigo === 'PLANOS_PENDENTES_DUPLICADOS' ? (
        <Alerta tom="atencao" titulo={TITULO_NAO_CRIADA} texto={textoDosTiposRepetidos(visivel.campos, planos)}>
          <LinhaDeAcoes>{soRascunho}</LinhaDeAcoes>
        </Alerta>
      ) : visivel.codigo === 'PLANO_INVALIDO' ? (
        <Alerta tom="perigo" titulo={TITULO_NAO_CRIADA} texto="Falta corrigir nos planos desta pasta:">
          <ListaPorPlano grupos={grupos} tom="perigo" />
          <LinhaDeAcoes>{soRascunho}</LinhaDeAcoes>
        </Alerta>
      ) : (
        <Alerta tom="atencao" titulo={TITULO_NAO_CRIADA} texto="Os planos podem ser publicados, mas confira os avisos:">
          <ListaPorPlano grupos={grupos} tom="atencao" />
          <LinhaDeAcoes>
            <Botao rotulo="Iniciar mesmo assim" tipo="secundario" carregando={enviando} aoTocar={() => enviar({ confirmarAvisos: true })} />
            {soRascunho}
          </LinhaDeAcoes>
        </Alerta>
      )}
    </View>
  ) : null;

  return { marcado, enviando, enviar: () => enviar(), reiniciar, opcao, resultado };
}

const estilos = StyleSheet.create({
  cartao: { borderWidth: 1, borderRadius: RAIO_CONTROLE, padding: espaco(1.5), gap: espaco(1) },
  // Alinhado ao texto da caixa (24 do quadrado + o vão).
  avisar: { marginLeft: 24 + espaco(1.5), borderTopWidth: 1, paddingTop: espaco(1) },
});
