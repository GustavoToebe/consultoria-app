import { WifiOff } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ErroApi } from '../api/cliente';
import { apagarTentativa, linkDaTentativa, listarDesafiosDoAluno, mostrarVideoDoDesafio, participarDoDesafio, sairDoDesafio } from '../api/comunidade';
import type { Desafio, MarcaDoDesafio } from '../api/comunidadeTipos';
import { CartaoDoDesafio } from '../comunidade/CartaoDoDesafio';
import { motivoSemEnvio, rascunhoJaEnviado, TEXTO_SO_MAIORES } from '../dominio/campeonatoDeMarca';
import { AVISO_AO_PARTICIPAR, podeParticipar, podeSair } from '../dominio/desafios';
import { useAluno } from '../offline/AlunoProvider';
import { carregarRascunhos, chaveDaTentativa, conciliarRascunhos, esquecerEnviado, esquecerRascunho, lerRascunho, temRascunho, type RascunhoDaTentativa } from '../offline/rascunhosDeTentativa';
import { useSessao } from '../sessao/SessaoProvider';
import { espaco } from '../tema/tokens';
import { VideoDoTreino } from '../treinador/treinoConcluido/VideoDoTreino';
import { useAviso } from '../ui/Aviso';
import { Botao } from '../ui/Botao';
import { MensagemDeErro } from '../ui/Campo';
import { textoDoErro } from '../ui/erros';
import { Esqueleto } from '../ui/Esqueleto';
import { Alerta, MensagemErro, Vazio } from '../ui/Estados';
import { Folha } from '../ui/Folha';
import { Grade } from '../ui/Grade';
import { LinhaDeAcoes } from '../ui/LinhaDeAcoes';
import { PainelConfirmacao } from '../ui/PainelConfirmacao';
import { Texto } from '../ui/Texto';
import { useCarregar } from '../ui/useCarregar';
import { enviandoAgora, enviarTentativa, textoDaFalhaDoEnvio } from './campeonatos/envioDaTentativa';
import { FolhaDeEnvio } from './campeonatos/FolhaDeEnvio';
import { FolhaDeInscricao } from './campeonatos/FolhaDeInscricao';
import { MinhasTentativas } from './campeonatos/MinhasTentativas';

/** Marca com inscrição: o estreitamento que o resto da tela usa. */
type ComMarca = Desafio & { marca: MarcaDoDesafio };
const comMarca = (d: Desafio): d is ComMarca => !!d.marca;

/** O que está por cima da lista (uma coisa de cada vez). O campeonato é lido da lista pelo id, para a folha acompanhar a recarga. */
type Aberto =
  | { tipo: 'entrar' | 'sair' | 'enviar'; desafioId: string }
  | { tipo: 'apagar'; desafioId: string; tentativaId: string }
  | { tipo: 'video'; desafioId: string; tentativaId: string; de: string };

const MENSAGEM_DE_SAIR = {
  CONSTANCIA: 'Você some do placar. Se entrar de novo, só contam os treinos a partir do novo dia.',
  MARCA: 'Você some do placar, e as marcas que a equipe ainda não decidiu são apagadas com o vídeo. As já decididas continuam contando nas suas tentativas se você entrar de novo.',
};

/** Aba "Campeonatos" do aluno: entrar, enviar a marca e sair são escolhas dele, sempre confirmadas na tela. */
export function DesafiosDoAluno() {
  const { avisar } = useAviso();
  const { online } = useAluno();
  const usuarioId = useSessao().usuario?.id ?? '';
  // Sem conexão a lista já lida continua na tela; quando a internet volta, busca de novo.
  const lista = useCarregar(online ? 'desafios-do-aluno' : null, () => listarDesafiosDoAluno());
  const [aberto, setAberto] = useState<Aberto | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // O envio é de cada campeonato e continua com a folha fechada: `true` = enviando, texto = por que falhou (vazio = terminou bem).
  const [envios, setEnvios] = useState<Record<string, true | string | undefined>>({});

  // Os rascunhos guardados no aparelho (nulo enquanto são lidos): a folha de envio só abre depois, e sem internet a lista
  // dos campeonatos com rascunho aparece mesmo quando o app foi reaberto.
  const [guardados, setGuardados] = useState<Desafio[] | null>(null);
  useEffect(() => {
    let vivo = true;
    void carregarRascunhos(usuarioId).then((achados) => { if (vivo) setGuardados(achados); });
    return () => { vivo = false; };
  }, [usuarioId]);
  // A confirmação chegou e o app fechou antes da resposta: a tentativa já está na lista, e o rascunho sai.
  useEffect(() => {
    if (!guardados || !lista.dados) return;
    for (const d of lista.dados) {
      if (!enviandoAgora(chaveDaTentativa(usuarioId, d.id)) && rascunhoJaEnviado(lerRascunho(chaveDaTentativa(usuarioId, d.id)).id, d)) void esquecerEnviado(usuarioId, d.id).catch(() => undefined);
    }
    // Campeonato que saiu da lista, encerrou ou foi abandonado leva o rascunho junto. A falha da lista não traz `dados`: nada é apagado.
    void conciliarRascunhos(usuarioId, lista.dados.filter(podeSair).map((d) => d.id)).catch(() => undefined);
  }, [lista.dados, guardados, usuarioId]);

  // O que está aberto quando um envio termina (o `aberto` daquela hora já é outro).
  const naTela = useRef<Aberto | null>(null);

  const mostrar = (a: Aberto | null) => { naTela.current = a; setAberto(a); };
  const abrir = (a: Aberto) => { setErro(null); mostrar(a); };
  const fechar = () => mostrar(null);

  /** Uma ação confirmada; deu errado = a mensagem fica onde a pessoa está. */
  const executar = async (acao: () => Promise<void>, feito: string) => {
    setOcupado(true);
    setErro(null);
    try {
      await acao();
      avisar(feito, 'sucesso');
      fechar();
    } catch (e) {
      setErro(textoDoErro(e));
    } finally {
      setOcupado(false);
      lista.recarregar();
    }
  };
  const mudarVideo = async (d: Desafio, visivel: boolean) => {
    const trocar = (valor: boolean) => { if (lista.dados) lista.definir(lista.dados.map((x) => (x.id === d.id ? { ...x, mostrarVideo: valor } : x))); };
    trocar(visivel);
    try {
      await mostrarVideoDoDesafio(d.id, visivel);
      avisar(visivel ? 'Os participantes podem ver o seu vídeo.' : 'Só você e a equipe veem o seu vídeo.', 'sucesso');
      lista.recarregar();
    } catch (e) {
      trocar(!visivel);
      avisar(textoDoErro(e), 'perigo');
    }
  };
  const enviar = async (d: Desafio, r: RascunhoDaTentativa) => {
    setEnvios((antes) => ({ ...antes, [d.id]: true }));
    let falha = '';
    const naFolha = () => naTela.current?.tipo === 'enviar' && naTela.current.desafioId === d.id;
    try {
      await enviarTentativa(usuarioId, d.id, r);
      avisar('Marca enviada. Agora é com a equipe.', 'sucesso');
      if (naFolha()) fechar();
    } catch (e) {
      falha = textoDaFalhaDoEnvio(e);
      // Com a folha aberta a falha aparece nela; fechada, o aviso a diz.
      if (!naFolha()) avisar(falha, 'perigo');
    }
    setEnvios((antes) => ({ ...antes, [d.id]: falha }));
    lista.recarregar();
  };

  const doAparelho = (guardados ?? []).filter((d) => temRascunho(chaveDaTentativa(usuarioId, d.id)));
  // Como a dieta: o guardado só sem conexão ou com o servidor fora; 4xx (acesso, contrato) nunca o usa.
  const foraDoAr = lista.erro instanceof ErroApi && (lista.erro.semConexao || lista.erro.status >= 500);
  const daTela = lista.dados ?? (doAparelho.length && (!online || foraDoAr) ? doAparelho : null);
  if (!daTela) {
    if (!online) return <Vazio Icone={WifiOff} texto="Sem conexão. Os campeonatos aparecem quando o aparelho voltar a ter internet." />;
    if (lista.erro) return <MensagemErro texto={textoDoErro(lista.erro)} erro={lista.erro} tentarDeNovo={lista.recarregar} />;
    return <Esqueleto />;
  }

  const semConexao = online ? undefined : 'Sem conexão com a internet.';
  const alvo = aberto ? daTela.find((d) => d.id === aberto.desafioId) : undefined;
  const envio = alvo ? envios[alvo.id] : undefined;
  const falhaDoPainel = erro ? <MensagemDeErro erro={erro} /> : null;
  const emEnvio = (d: Desafio) => envios[d.id] === true || enviandoAgora(chaveDaTentativa(usuarioId, d.id));

  const acoesDe = (d: Desafio) => {
    if (podeParticipar(d)) {
      if (d.podeParticipar === false) return <Texto variante="suave">{TEXTO_SO_MAIORES}</Texto>;
      return (
        <LinhaDeAcoes>
          <Botao rotulo="Participar" rotuloAcessivel={`Participar: ${d.titulo}`} desabilitado={!online} motivo={semConexao} aoTocar={() => abrir({ tipo: 'entrar', desafioId: d.id })} />
        </LinhaDeAcoes>
      );
    }
    if (!podeSair(d)) return undefined;
    const semEnvio = motivoSemEnvio(d);
    return (
      <LinhaDeAcoes>
        {d.marca && d.situacao !== 'EM_VALIDACAO' ? (
          <Botao rotulo="Enviar marca" rotuloAcessivel={`Enviar marca: ${d.titulo}`} carregando={emEnvio(d)} desabilitado={!!semEnvio} motivo={semEnvio ?? undefined}
            aoTocar={() => abrir({ tipo: 'enviar', desafioId: d.id })} />
        ) : null}
        <Botao rotulo="Sair do campeonato" rotuloAcessivel={`Sair do campeonato: ${d.titulo}`} tipo="secundario" desabilitado={!online || emEnvio(d)}
          motivo={semConexao ?? 'Espere a marca terminar de enviar.'} aoTocar={() => abrir({ tipo: 'sair', desafioId: d.id })} />
      </LinhaDeAcoes>
    );
  };

  return (
    <View style={estilos.blocos}>
      {online ? null : <Alerta tom="atencao" texto="Sem conexão. Isto é o que foi lido por último; nada é enviado até a internet voltar." />}
      {lista.erro ? <MensagemErro texto={textoDoErro(lista.erro)} erro={lista.erro} tentarDeNovo={lista.recarregar} /> : null}
      {daTela.length ? (
        <Grade gap={espaco(2)} alinhar="inicio">
          {daTela.map((d) => (
            // O que veio do aparelho não tem placar (nada dos colegas é guardado).
            <CartaoDoDesafio key={d.id} desafio={d} acoes={acoesDe(d)} semPlacar={!lista.dados}
              aoVerVideo={(l) => { if (l.videoTentativaId) abrir({ tipo: 'video', desafioId: d.id, tentativaId: l.videoTentativaId, de: l.voce ? 'Você' : l.nome }); }}>
              {comMarca(d) && d.participando ? (
                <MinhasTentativas desafio={d} marca={d.marca} doAparelho={!lista.dados} aoMostrarVideo={(visivel) => void mudarVideo(d, visivel)}
                  aoVer={(t) => abrir({ tipo: 'video', desafioId: d.id, tentativaId: t.id, de: 'Você' })}
                  aoApagar={(t) => abrir({ tipo: 'apagar', desafioId: d.id, tentativaId: t.id })} />
              ) : null}
            </CartaoDoDesafio>
          ))}
        </Grade>
      ) : <Vazio texto="Nenhum campeonato por enquanto. Quando o seu treinador publicar um, ele aparece aqui." />}

      {aberto?.tipo === 'entrar' && alvo && comMarca(alvo) ? (
        <FolhaDeInscricao desafio={alvo} marca={alvo.marca} enviando={ocupado} erro={erro} aoFechar={fechar}
          aoParticipar={() => void executar(() => participarDoDesafio(alvo.id, true), 'Você está no campeonato.')} />
      ) : null}
      <PainelConfirmacao visivel={aberto?.tipo === 'entrar' && !!alvo && !comMarca(alvo)} titulo="Participar do campeonato?" mensagem={AVISO_AO_PARTICIPAR}
        rotuloConfirmar="Participar" carregando={ocupado} aoCancelar={fechar}
        aoConfirmar={() => void executar(() => participarDoDesafio(aberto?.desafioId ?? ''), 'Você está no campeonato.')}>{falhaDoPainel}</PainelConfirmacao>
      <PainelConfirmacao visivel={aberto?.tipo === 'sair'} titulo="Sair do campeonato?" mensagem={MENSAGEM_DE_SAIR[alvo?.tipo ?? 'CONSTANCIA']}
        rotuloConfirmar="Sair do campeonato" perigo carregando={ocupado} aoCancelar={fechar}
        aoConfirmar={() => void executar(async () => { await sairDoDesafio(aberto?.desafioId ?? ''); await esquecerRascunho(usuarioId, aberto?.desafioId ?? '').catch(() => undefined); }, 'Você saiu do campeonato.')}>{falhaDoPainel}</PainelConfirmacao>
      <PainelConfirmacao visivel={aberto?.tipo === 'apagar'} titulo="Apagar esta tentativa?" mensagem="A marca e o vídeo são apagados, e a tentativa volta a ficar livre. Não dá para desfazer."
        rotuloConfirmar="Apagar tentativa" perigo carregando={ocupado} aoCancelar={fechar}
        aoConfirmar={() => { if (aberto?.tipo === 'apagar') void executar(() => apagarTentativa(aberto.desafioId, aberto.tentativaId), 'Tentativa apagada.'); }}>{falhaDoPainel}</PainelConfirmacao>
      {aberto?.tipo === 'enviar' && guardados && alvo && comMarca(alvo) ? (
        <FolhaDeEnvio desafio={alvo} marca={alvo.marca} usuarioId={usuarioId} online={online} enviando={emEnvio(alvo)}
          erro={typeof envio === 'string' ? envio : null} aoEnviar={(r) => void enviar(alvo, r)} aoFechar={fechar} />
      ) : null}
      {aberto?.tipo === 'video' ? (
        <Folha visivel titulo="Vídeo da marca" subtitulo={aberto.de} aoFechar={fechar}>
          <VideoDoTreino jaAberto midia={{ id: aberto.tentativaId, duracaoSegundos: null }} buscarLink={() => linkDaTentativa(aberto.desafioId, aberto.tentativaId)} />
        </Folha>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  blocos: { gap: espaco(3) },
});
