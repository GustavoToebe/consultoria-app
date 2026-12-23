import { usePathname, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { ErroApi } from '../../api/cliente';
import { confirmarPropostaDoAgente, executarAcaoDoAgente, propostaDoAgente, reconfirmarPropostaDoAgente, recusarPropostaDoAgente } from '../../api/rotas';
import {
  acaoFoiRecusada, alvoDoCaminho, contextoDaRota, nomeDigitadoConfere, nomeNoAlvo, situacaoNaTela, TEXTOS_DA_ACAO, TEXTOS_DA_SITUACAO, type AcaoNaTela,
} from '../../dominio/agente';
import { resumoDaCobranca } from '../../dominio/financeiro';
import { horaEmBrasilia } from '../../dominio/resumoDeAuditoria';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco, fontes } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { elementoDaWeb } from '../../ui/Balao';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Cartao } from '../../ui/Cartao';
import { codigoApi, errosPorCampo, textoDoErro } from '../../ui/erros';
import { Alerta } from '../../ui/Estados';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { mostrarAcaoFeita, relerCobranca } from './acaoNaTela';
import { useAgente } from './agente';
import { useIrPara } from './useIrPara';

const SEM_INTERNET = 'Sem internet: a confirmação precisa de conexão.';

/** O relógio só anda uma vez: quando o prazo da proposta acaba com o cartão na tela. */
function useSituacao(a: AcaoNaTela) {
  const [agora, setAgora] = useState(() => Date.now());
  const prazo = Date.parse(a.expiraEm);
  useEffect(() => {
    const relogio = setTimeout(() => setAgora(Math.max(Date.now(), prazo)), Math.max(0, prazo - Date.now()));
    return () => clearTimeout(relogio);
  }, [prazo]);
  return situacaoNaTela(a, agora);
}

/**
 * Uma ação sensível (dinheiro, exclusão, acesso) que o assistente só propôs. Continuar relê o alvo no servidor e abre a segunda
 * confirmação; só ela libera a requisição, que sai UMA vez pela rota comum. Queda da rede no meio nunca repete: pergunta ao
 * servidor o que houve e, sem resposta, diz que não sabe.
 */
export function CartaoAcaoSensivel({ acao: a }: { acao: AcaoNaTela }) {
  const { mudarAcao, marcarExcluido } = useAgente()!;
  const { offline } = useSessao();
  const { avisar } = useAviso();
  const irPara = useIrPara();
  const caminho = usePathname();
  const situacao = useSituacao(a);
  const [passo, setPasso] = useState<'continuar' | 'recusar' | 'confirmar' | 'conferir' | null>(null);
  const [painel, setPainel] = useState(false);
  const [nome, setNome] = useState('');
  const [erroDoNome, setErroDoNome] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const cartao = useRef<View>(null);
  const ocupado = useRef(false);

  const { selo, tom, texto } = TEXTOS_DA_SITUACAO[situacao];
  const textos = TEXTOS_DA_ACAO[a.acao];
  const aConfirmar = situacao === 'PROPOSTA' || situacao === 'CONFIRMADA';
  const fazendo = passo === 'confirmar' && situacao === 'EXECUTANDO';
  const semResultado = !fazendo && (situacao === 'EXECUTANDO' || situacao === 'INCERTA');
  const dinheiro = a.area === 'DINHEIRO';
  const gravada = useCarregar(situacao === 'EXECUTADA' && a.cobrancaId ? `acao-feita:${a.id}` : null, async () => {
    const [cobranca, proposta] = await Promise.all([relerCobranca(a.alunoId, a.cobrancaId!), propostaDoAgente(a.id)]);
    return { resumo: resumoDaCobranca(cobranca), alvo: proposta.alvo };
  });
  const alvo = gravada.dados?.alvo ?? a.alvo;
  const ondeConferir = dinheiro ? `/treinador/financeiro?aba=cobrancas&alunoId=${a.alunoId}` : `/treinador/alunos/${a.alunoId}`;

  const reler = async () => mudarAcao(a.id, await propostaDoAgente(a.id));

  /** Um passo por vez. O que deu errado antes de a ação sair se resolve relendo a proposta: o servidor diz se ela ainda vale. */
  const rodar = async (qual: NonNullable<typeof passo>, tarefa: () => Promise<void>) => {
    if (ocupado.current) return;
    ocupado.current = true;
    setPasso(qual);
    setErro(null);
    try {
      await tarefa();
    } catch (e) {
      setErro(textoDoErro(e));
      if (qual !== 'conferir') await reler().catch(() => undefined);
    } finally {
      ocupado.current = false;
      setPasso(null);
      // O botão tocado pode ter saído da tela: o foco fica no cartão, e não no começo da página.
      // E o aviso que apareceu faz o cartão crescer: os botões do fim continuam à vista.
      if (Platform.OS === 'web') setTimeout(() => {
        const elemento = elementoDaWeb(cartao.current);
        if (document.activeElement === document.body) elemento?.focus();
        elemento?.scrollIntoView({ block: 'end' });
      }, 50);
    }
  };

  const continuar = () => rodar('continuar', async () => {
    mudarAcao(a.id, await confirmarPropostaDoAgente(a.id));
    setNome('');
    setErroDoNome(null);
    setPainel(true);
  });

  const confirmar = () => rodar('confirmar', async () => {
    const liberada = await reconfirmarPropostaDoAgente(a.id, a.exigeNome ? nome.trim() : undefined).catch((e: unknown) => {
      if (codigoApi(e) !== 'NOME_NAO_CONFERE') { setPainel(false); throw e; }
      setErroDoNome(errosPorCampo(e).nomeDigitado ?? textoDoErro(e));
      return null;
    });
    if (!liberada) return;
    const { requisicao } = liberada;
    // Daqui em diante, na dúvida, "sem resposta": minimizar a conversa agora não pode deixar o cartão oferecendo confirmar.
    mudarAcao(a.id, { situacao: 'EXECUTANDO', cobrancaId: dinheiro ? alvoDoCaminho(requisicao.caminho) ?? undefined : undefined });
    let resposta: unknown;
    try {
      resposta = await executarAcaoDoAgente(a.id, requisicao);
    } catch (e) {
      setPainel(false);
      if (acaoFoiRecusada({ status: e instanceof ErroApi ? e.status : 0, codigo: codigoApi(e) })) {
        mudarAcao(a.id, { situacao: 'FALHOU' });
        setErro(textoDoErro(e));
      } else await reler().catch(() => undefined);
      return;
    }
    setPainel(false);
    mudarAcao(a.id, { situacao: 'EXECUTADA' });
    mostrarAcaoFeita(a, requisicao.caminho, resposta);
    avisar(textos.feito, 'sucesso');
    // O plano excluído está aberto atrás da conversa: salvar ali já não acharia nada.
    const rota = contextoDaRota(caminho);
    const excluido = a.area === 'EXCLUSAO' ? alvoDoCaminho(requisicao.caminho) : null;
    if (excluido) marcarExcluido(excluido);
    if (excluido && rota && 'planoId' in rota && rota.planoId === excluido) irPara(`/treinador/alunos/${a.alunoId}` as Href);
  });

  const recusar = () => rodar('recusar', async () => mudarAcao(a.id, await recusarPropostaDoAgente(a.id)));

  const resumo = alvo ? (
    <>
      <Texto style={estilos.alvo}>{alvo}</Texto>
      {aConfirmar || passo === 'confirmar' ? (
        <View role="list" style={estilos.linhas}>{a.efeito.map((e) => <Texto key={e} role="listitem">• {e}</Texto>)}</View>
      ) : null}
    </>
  ) : <Texto cor="suave">Seu perfil não mostra os dados desta ação.</Texto>;

  return (
    <View ref={cartao} tabIndex={Platform.OS === 'web' ? -1 : undefined} role="group" aria-label={a.titulo} testID="acao-sensivel">
      <Cartao titulo={a.titulo} nivel={3} aoLadoDoTitulo={fazendo ? <Selo texto="Fazendo…" /> : <Selo texto={selo} tipo={tom} />}>
        {resumo}
        {erro && (aConfirmar || situacao === 'FALHOU') ? <Alerta tom={situacao === 'FALHOU' ? 'perigo' : 'atencao'} texto={erro} /> : null}
        {semResultado ? <Alerta tom="atencao" texto={[texto, erro].filter(Boolean).join(' ')} /> : texto && !fazendo ? <Texto variante="suave">{texto}</Texto> : null}
        {aConfirmar && alvo ? <Texto variante="suave">Nada muda antes de você confirmar duas vezes. Vale até {horaEmBrasilia(a.expiraEm)}.</Texto> : null}
        {gravada.dados ? (
          <View>
            <Texto variante="pequeno">Ficou gravado</Texto>
            <Texto style={estilos.alvo}>{gravada.dados.resumo}</Texto>
          </View>
        ) : gravada.erro ? (
          <Alerta tom="atencao" texto="A ação foi feita, mas não deu para ler o que ficou gravado.">
            <Botao rotulo="Ler de novo" tipo="secundario" tamanho="pequeno" cheio={false} aoTocar={gravada.recarregar} />
          </Alerta>
        ) : gravada.carregando ? <Texto variante="suave">Lendo o que ficou gravado…</Texto> : null}
        {aConfirmar || situacao === 'LIBERADA' ? (
          <LinhaDeAcoes>
            {aConfirmar && alvo ? (
              <Botao rotulo="Continuar" rotuloAcessivel={`Continuar: ${a.titulo}`} tamanho="pequeno" carregando={passo === 'continuar'}
                desabilitado={offline || passo !== null} motivo={offline ? SEM_INTERNET : undefined} aoTocar={() => void continuar()} />
            ) : null}
            <Botao rotulo="Recusar" rotuloAcessivel={`Recusar: ${a.titulo}`} tipo="secundario" tamanho="pequeno" carregando={passo === 'recusar'}
              desabilitado={offline || passo !== null} aoTocar={() => void recusar()} />
          </LinhaDeAcoes>
        ) : null}
        {semResultado ? (
          <LinhaDeAcoes>
            <Botao rotulo="Conferir situação" tipo="secundario" tamanho="pequeno" carregando={passo === 'conferir'} aoTocar={() => void rodar('conferir', reler)} />
            <Botao rotulo={dinheiro ? 'Abrir cobranças do aluno' : 'Abrir ficha do aluno'} tipo="secundario" tamanho="pequeno" aoTocar={() => irPara(ondeConferir as Href)} />
          </LinhaDeAcoes>
        ) : null}
      </Cartao>
      <PainelConfirmacao visivel={painel && (aConfirmar || passo === 'confirmar')} titulo={textos.pergunta} mensagem="É a última confirmação: a ação é feita na hora."
        rotuloConfirmar={textos.confirmar} rotuloCancelar="Voltar" perigo={textos.perigo} carregando={passo === 'confirmar'}
        desabilitado={a.exigeNome && !nomeDigitadoConfere(a.alvo ?? '', nome)} motivo="Digite o nome do aluno para liberar."
        aoCancelar={() => { if (!ocupado.current) setPainel(false); }} aoConfirmar={() => void confirmar()}>
        {resumo}
        {a.exigeNome && a.alvo ? (
          <View style={estilos.nome}>
            <Campo rotulo={`Digite o nome do aluno para confirmar: ${nomeNoAlvo(a.alvo)}`} valor={nome} aoMudar={(t) => { setNome(t); setErroDoNome(null); }}
              erro={erroDoNome} autoCapitalize="words" autoCorrect={false} autoComplete="off" editable={passo === null} />
          </View>
        ) : null}
      </PainelConfirmacao>
    </View>
  );
}

const estilos = StyleSheet.create({
  alvo: { fontFamily: fontes.semi },
  linhas: { gap: espaco(0.5) },
  nome: { marginTop: espaco(1) },
});
