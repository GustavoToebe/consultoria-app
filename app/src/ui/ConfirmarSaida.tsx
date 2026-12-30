import { router } from 'expo-router';
import { Trash2 } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { entradaDoPublico } from '../dominio/entradaPorPublico';
import { listarRascunhosDesktop, obterResumoFilaDesktop } from '../offline/repositorioDesktop';
import { ehDesktop } from '../plataforma/ambiente';
import { useSessao } from '../sessao/SessaoProvider';
import { espaco } from '../tema/tokens';
import { Botao } from './Botao';
import { MensagemDeErro } from './Campo';
import { useSaidaGuardada } from './GuardaDeSaida';
import { PainelConfirmacao } from './PainelConfirmacao';
import { Texto } from './Texto';

/** O `router.replace` do logout chega depois do `await`: a liberação dura até ele (e o `beforeRemove` dele) passar. */
const TEMPO_DA_LIBERACAO_MS = 1000;

/** A saída em si: libera a guarda dos editores, sai e volta à entrada do público que saiu. */
export function useSairDaConta() {
  const sessao = useSessao();
  const { liberar } = useSaidaGuardada();
  return async (opcoes?: { apagar: boolean }, antesDeTrocarDeTela?: () => void) => {
    const soltar = liberar();
    // Lido antes de sair: depois o usuário é nulo.
    const entrada = sessao.usuario ? entradaDoPublico(sessao.usuario.papel) : '/entrar';
    try {
      await sessao.sair(opcoes);
      antesDeTrocarDeTela?.();
      router.replace(entrada);
    } finally {
      setTimeout(soltar, TEMPO_DA_LIBERACAO_MS);
    }
  };
}

/**
 * Confirmação de sair da conta (treinador e aluno), a única pergunta da saída: com alteração não salva num editor ela
 * mesma avisa (o editor não pergunta de novo, porque a saída fica liberada até o logout terminar). `aviso` troca o
 * texto quando há outro o que perder, como registros ainda não enviados do aluno; nesses casos o botão vira de perigo.
 * No desktop o "Sair" apaga o banco local: rascunho ou fila ainda não enviados também são avisados.
 * `perda` (aluno com algo por enviar): o botão vira "Sair e guardar" e aparece "Sair e apagar deste aparelho", que
 * confirma dizendo o que se perde; se não der para apagar, a pessoa continua na conta e o painel diz isso.
 */
export function ConfirmarSaida({ visivel, aoFechar, aviso, perda }: { visivel: boolean; aoFechar: () => void; aviso?: string | null; perda?: string | null }) {
  const { pendente } = useSaidaGuardada();
  const sairDaConta = useSairDaConta();
  const [saindo, setSaindo] = useState(false);
  // O texto da perda fica congelado na confirmação: o envio em segundo plano não troca o botão debaixo do dedo.
  const [apagando, setApagando] = useState<string | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [soNoComputador, setSoNoComputador] = useState(false);
  useEffect(() => {
    if (!visivel || !ehDesktop()) return;
    let ativo = true;
    Promise.all([obterResumoFilaDesktop(), listarRascunhosDesktop()]).then(
      ([fila, rascunhos]) => {
        if (ativo) setSoNoComputador(fila.estadoGeral !== 'sincronizado' || rascunhos.some((r) => r.estado !== 'sincronizado'));
      },
      () => undefined,
    );
    return () => {
      ativo = false;
    };
  }, [visivel]);
  const fechar = () => {
    setApagando(null);
    setFalhou(false);
    aoFechar();
  };
  const sair = async (opcoes?: { apagar: boolean }) => {
    setSaindo(true);
    setFalhou(false);
    try {
      await sairDaConta(opcoes, () => {
        setSaindo(false);
        fechar();
      });
    } catch {
      setSaindo(false);
      setFalhou(true);
    }
  };
  const confirmaApagar = apagando !== null;
  const naoSalvo = visivel && pendente();
  const local = visivel && soNoComputador ? 'Há alterações guardadas só neste computador que ainda não foram enviadas; sair as apaga.' : null;
  const mensagem = [naoSalvo ? 'Há alterações que ainda não foram salvas; se sair agora, elas serão perdidas.' : null, local, aviso]
    .filter(Boolean)
    .join(' ');
  return (
    <PainelConfirmacao
      visivel={visivel}
      titulo={confirmaApagar ? 'Apagar deste aparelho?' : 'Sair da conta?'}
      mensagem={confirmaApagar
        ? `${apagando} Os rascunhos, as fotos e os vídeos deste aparelho também são apagados. Não dá para desfazer.`
        : mensagem || 'Você vai precisar entrar de novo com e-mail e senha.'}
      rotuloConfirmar={confirmaApagar ? 'Sair e apagar' : perda ? 'Sair e guardar' : 'Sair'}
      perigo={confirmaApagar || (perda ? naoSalvo : !!aviso || !!local || naoSalvo)}
      carregando={saindo}
      aoConfirmar={() => void sair(confirmaApagar ? { apagar: true } : undefined)}
      // Apagando, o painel fica: é nele que a falha aparece.
      aoCancelar={confirmaApagar && saindo ? () => undefined : fechar}
    >
      {confirmaApagar && falhou ? <MensagemDeErro erro="Não foi possível apagar tudo deste aparelho. Parte pode já ter sido apagada. Você continua na conta: tente de novo." /> : null}
      {perda && !apagando ? (
        <View style={estilos.apagar}>
          <Botao rotulo="Sair e apagar deste aparelho" tipo="perigo" Icone={Trash2} desabilitado={saindo} aoTocar={() => setApagando(perda)} />
          <Texto variante="suave">Use em aparelho emprestado</Texto>
        </View>
      ) : null}
    </PainelConfirmacao>
  );
}

const estilos = StyleSheet.create({
  apagar: { gap: espaco(0.5), alignItems: 'flex-start' },
});
