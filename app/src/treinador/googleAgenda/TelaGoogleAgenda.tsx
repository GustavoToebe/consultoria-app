import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { CalendarPlus, Unplug } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { autorizarGoogleAgenda, conectarGoogleAgenda, desconectarGoogleAgenda, obterGoogleAgenda } from '../../api/rotas';
import { cartaoDaSituacao, retornoDoGoogle } from '../../dominio/googleAgenda';
import { useSessao } from '../../sessao/SessaoProvider';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { Cartao } from '../../ui/Cartao';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Selo } from '../../ui/Selo';
import { Tela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';
import { textoDoErro } from '../../ui/erros';
import { useCarregar } from '../../ui/useCarregar';

/**
 * A conta do Google do próprio membro (`docs/planos/google-agenda.md`). É também o retorno da autorização: o Google volta
 * para cá com `?code=&state=`, e a conexão é concluída uma vez, com a sessão. Conectar só na web (o retorno é um endereço
 * web); no celular a tela mostra a situação e desconecta. Chave desligada no servidor: a tela não existe.
 */
export function TelaGoogleAgenda() {
  const { googleAgendaHabilitado } = useSessao();
  return googleAgendaHabilitado ? <Conteudo /> : <Redirect href="/treinador" />;
}

function Conteudo() {
  const { avisar } = useAviso();
  const retorno = retornoDoGoogle(useLocalSearchParams<{ code?: string; state?: string; error?: string }>());
  const concluido = useRef(false);
  // Enquanto conclui não consulta: a situação lida antes da resposta diria "Não conectada".
  const dados = useCarregar(retorno ? null : 'google-agenda', obterGoogleAgenda);
  const [ocupado, setOcupado] = useState(false);
  const [confirmar, setConfirmar] = useState(false);

  useEffect(() => {
    if (!retorno || concluido.current) return;
    concluido.current = true;
    // O endereço perde o código e o state: recarregar a página não repete o pedido.
    const limpar = () => router.replace('/treinador/google-agenda');
    if (retorno === 'recusado') {
      avisar('Conexão cancelada no Google.', 'neutro');
      limpar();
      return;
    }
    conectarGoogleAgenda(retorno.codigo, retorno.estado)
      .then(() => avisar('Google Agenda conectado.', 'sucesso'))
      .catch((e: unknown) => avisar(textoDoErro(e), 'perigo'))
      .finally(limpar);
  }, [retorno, avisar]);

  const conectar = async () => {
    setOcupado(true);
    try {
      window.location.assign((await autorizarGoogleAgenda()).url);
    } catch (e: unknown) {
      avisar(textoDoErro(e), 'perigo');
      setOcupado(false);
    }
  };

  const desconectar = async () => {
    setOcupado(true);
    try {
      await desconectarGoogleAgenda();
      setConfirmar(false);
      avisar('Google Agenda desconectado.', 'neutro');
      dados.recarregar();
    } catch (e: unknown) {
      avisar(textoDoErro(e), 'perigo');
    } finally {
      setOcupado(false);
    }
  };

  const cartao = dados.dados && !retorno ? cartaoDaSituacao(dados.dados.situacao) : null;

  return (
    <Tela bordas={['top']}>
      <Cabecalho titulo="Google Agenda" descricao="Seus compromissos na sua agenda do Google." />

      {dados.erro ? <MensagemErro texto={textoDoErro(dados.erro)} erro={dados.erro} tentarDeNovo={dados.recarregar} /> : null}
      {!cartao && !dados.erro ? <Esqueleto texto={retorno ? 'Conectando ao Google' : 'Carregando o Google Agenda'} /> : null}

      {cartao ? (
        <Cartao titulo="Sua conta do Google" acoes={<Selo texto={cartao.selo} tipo={cartao.tipo} />}>
          <Texto>{cartao.texto}</Texto>
          <Texto variante="suave">
            Vão só o tipo (por exemplo, “Consulta”, “Compromisso” ou “Retorno”), a data, o horário, o local e o link da chamada. O título
            que você escreveu, os nomes e as observações não vão. O retorno vai como dia inteiro. O local e o link vão como foram escritos:
            evite nomes neles. A sincronização é só daqui para o Google.
          </Texto>
          {cartao.acao === 'desconectar' ? (
            <LinhaDeAcoes>
              <Botao rotulo="Desconectar" tipo="perigoTexto" Icone={Unplug} aoTocar={() => setConfirmar(true)} />
            </LinhaDeAcoes>
          ) : cartao.acao === null ? null : Platform.OS === 'web' ? (
            <LinhaDeAcoes>
              <Botao rotulo="Conectar ao Google" tipo="primario" Icone={CalendarPlus} carregando={ocupado} aoTocar={() => void conectar()} />
            </LinhaDeAcoes>
          ) : (
            <Texto variante="suave">Para conectar, abra o app no navegador e vá em Configurações › Google Agenda.</Texto>
          )}
        </Cartao>
      ) : null}

      <PainelConfirmacao
        visivel={confirmar}
        titulo="Desconectar o Google Agenda?"
        mensagem="A agenda “Overtraining” é apagada da sua conta do Google. Se o Google não permitir, apague-a por lá. Sua agenda continua aqui."
        rotuloConfirmar="Desconectar"
        perigo
        carregando={ocupado}
        aoConfirmar={() => void desconectar()}
        aoCancelar={() => setConfirmar(false)}
      />
    </Tela>
  );
}
