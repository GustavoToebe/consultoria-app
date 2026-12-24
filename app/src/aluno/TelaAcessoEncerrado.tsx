import { LogOut, RefreshCw } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ErroApi } from '../api/cliente';
import type { OrigemDoPrazo } from '../api/tipos';
import { textosDoAcessoEncerrado } from '../dominio/prazoDeAcesso';
import { useSessao } from '../sessao/SessaoProvider';
import { espaco } from '../tema/tokens';
import { useAviso } from '../ui/Aviso';
import { Botao } from '../ui/Botao';
import { textoDoErro } from '../ui/erros';
import { LinhaDeAcoes } from '../ui/LinhaDeAcoes';
import { Tela } from '../ui/Tela';
import { Texto } from '../ui/Texto';
import { ContatoDoAcessoPausado } from './financeiro/ContatoDoAcessoPausado';

const MENSAGEM_AO_TREINADOR = 'Olá! Meu período de acesso ao app terminou e quero continuar.';

/**
 * O teste ou a liberação terminou: o aluno continua entrando, mas só vê esta tela. Fica fora do `AlunoProvider` (não lê o
 * aparelho nem sincroniza) e não fala de cobrança: vencer o prazo não gera dívida.
 */
export function TelaAcessoEncerrado({ origem }: { origem: OrigemDoPrazo }) {
  const { recarregarPerfil, sair, whatsappDaConsultoria, emailDaConsultoria } = useSessao();
  const { avisar } = useAviso();
  const [verificando, setVerificando] = useState(false);
  const { titulo, texto } = textosDoAcessoEncerrado(origem);

  const verificar = () => {
    setVerificando(true);
    // Liberado, o layout desmonta esta tela sozinho.
    recarregarPerfil()
      .then(() => avisar('Acesso verificado.', 'neutro'))
      .catch((erro) => avisar(erro instanceof ErroApi && erro.semConexao
        ? 'Conecte-se à internet para verificar o acesso.' : textoDoErro(erro), 'perigo'))
      .finally(() => setVerificando(false));
  };

  return (
    <Tela largura={720}>
      <View style={estilos.cabecalho}>
        <Texto variante="titulo" nivel={1}>{titulo}</Texto>
        <Texto variante="suave">{texto}</Texto>
      </View>
      <ContatoDoAcessoPausado whatsapp={whatsappDaConsultoria} email={emailDaConsultoria} mensagem={MENSAGEM_AO_TREINADOR} principal />
      <LinhaDeAcoes alinhar="inicio">
        <Botao rotulo="Verificar meu acesso" tipo="secundario" Icone={RefreshCw} carregando={verificando} aoTocar={verificar} />
        <Botao rotulo="Sair" tipo="fantasma" Icone={LogOut} aoTocar={() => { void sair(); }} />
      </LinhaDeAcoes>
    </Tela>
  );
}

const estilos = StyleSheet.create({
  cabecalho: { gap: espaco(1) },
});
