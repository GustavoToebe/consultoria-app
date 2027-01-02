import { LogOut, RefreshCw } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ErroApi } from '../api/cliente';
import type { OrigemDoPrazo } from '../api/tipos';
import { avisoDaFilaParada, textosDoAcessoEncerrado } from '../dominio/prazoDeAcesso';
import { novoUid } from '../dominio/uid';
import { abrirRepositorio } from '../offline/abrirRepositorio';
import { useSessao } from '../sessao/SessaoProvider';
import { espaco, LARGURA_LEITURA_DO_ALUNO } from '../tema/tokens';
import { useAviso } from '../ui/Aviso';
import { Botao } from '../ui/Botao';
import { textoDoErro } from '../ui/erros';
import { LinhaDeAcoes } from '../ui/LinhaDeAcoes';
import { Tela } from '../ui/Tela';
import { Texto } from '../ui/Texto';
import { ContatoDoAcessoPausado } from './financeiro/ContatoDoAcessoPausado';
import { RetiradaNoBloqueio } from './paginaDaConsultoria/RetirarDaPagina';
import { RetiradaDoFeedback } from './RetiradaDoFeedback';

const MENSAGEM_AO_TREINADOR = 'Olá! Meu período de acesso ao app terminou e quero continuar.';

/**
 * O teste ou a liberação terminou: o aluno continua entrando, mas só vê esta tela. Fica fora do `AlunoProvider` (não lê o
 * aparelho nem sincroniza) e não fala de cobrança: vencer o prazo não gera dívida.
 */
export function TelaAcessoEncerrado({ origem }: { origem: OrigemDoPrazo }) {
  const { usuario, recarregarPerfil, sair, whatsappDaConsultoria, emailDaConsultoria } = useSessao();
  const filaParada = useFilaParada(usuario?.id);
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
    <Tela largura={LARGURA_LEITURA_DO_ALUNO}>
      <View style={estilos.cabecalho}>
        <Texto variante="titulo" nivel={1}>{titulo}</Texto>
        <Texto>{texto}</Texto>
      </View>
      <ContatoDoAcessoPausado whatsapp={whatsappDaConsultoria} email={emailDaConsultoria} mensagem={MENSAGEM_AO_TREINADOR} principal />
      {filaParada ? <Texto accessibilityLiveRegion="polite" aria-live="polite">{filaParada}</Texto> : null}
      <LinhaDeAcoes alinhar="inicio">
        <Botao rotulo="Verificar meu acesso" tipo="secundario" Icone={RefreshCw} carregando={verificando} aoTocar={verificar} />
        <Botao rotulo="Sair" tipo="fantasma" Icone={LogOut} aoTocar={() => { void sair(); }} />
      </LinhaDeAcoes>
      <RetiradaNoBloqueio usuarioId={usuario?.id} />
      <RetiradaDoFeedback usuarioId={usuario?.id} />
    </Tela>
  );
}

/** Lê o que ficou por enviar no aparelho (o `AlunoProvider` não está montado aqui). */
function useFilaParada(usuarioId: string | undefined): string | null {
  const [aviso, setAviso] = useState<string | null>(null);
  useEffect(() => {
    if (!usuarioId) return;
    let vivo = true;
    const r = abrirRepositorio(usuarioId, novoUid);
    Promise.all([r.listar(), r.listarSessoesConcluidas(), r.listarMobilidade(), r.listarAgua(), r.listarMarcacoesDaDieta(), r.listarNotas(), r.listarMidias(), r.lerAparelhos(), r.listarCardios(), r.lerCardioEmAndamento(), r.lerRascunhosDeSerie()])
      .then(([registros, sessoesConcluidasNoAparelho, mobilidadeNoAparelho, aguaNoAparelho, marcacoesNoAparelho, notasNoAparelho, midias, aparelhos, cardiosNoAparelho, cardioEmAndamento, rascunhosDeSerie]) => {
        if (!vivo) return;
        setAviso(avisoDaFilaParada({
          registros, sessoesConcluidasNoAparelho, mobilidadeNoAparelho, aguaNoAparelho, marcacoesNoAparelho, notasNoAparelho, midias, aparelhos, cardiosNoAparelho, cardioEmAndamento, rascunhosDeSerie,
        }));
      })
      .catch(() => undefined)
      .finally(() => void r.fechar().catch(() => undefined));
    return () => { vivo = false; };
  }, [usuarioId]);
  return aviso;
}

const estilos = StyleSheet.create({
  cabecalho: { gap: espaco(1) },
});
