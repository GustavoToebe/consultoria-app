import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { enviarEntrega, marcarEntregaVista, resolverEntrega, responderEntrega, type EntregaDeAutomacao } from '../../api/automacoes';
import { MAXIMO_DA_MENSAGEM, motivoDaEntrega, SITUACAO_DA_ENTREGA } from '../../dominio/automacoes';
import { dataHoraParaTela } from '../../dominio/formatos';
import { linkDoWhatsApp } from '../../dominio/telefone';
import { CaixaDeResposta, Respostas } from '../../mensagens/Conversa';
import { espaco } from '../../tema/tokens';
import { abrirLinkExterno } from '../../ui/abrirLinkExterno';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Cartao } from '../../ui/Cartao';
import { textoDoErro } from '../../ui/erros';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';

/**
 * Um aviso das Automações: pendente (revisar o texto e enviar, falar por fora ou descartar) ou a conversa enviada (respostas
 * do aluno). Sem `REGISTRO_REAGIR` é só leitura.
 */
export function CartaoDaEntrega({ entrega, podeAgir, aoMudar, aoEditar, abriuWhatsapp, aoAbrirWhatsapp }: {
  entrega: EntregaDeAutomacao; podeAgir: boolean; aoMudar: () => void;
  /** O texto que está no campo, para o "Enviar todos no app" levar a edição. */
  aoEditar?: (texto: string) => void;
  /** Guardado pela tela: trocar de aba desmonta o cartão. */
  abriuWhatsapp: boolean; aoAbrirWhatsapp: () => void;
}) {
  const { avisar } = useAviso();
  const [texto, setTexto] = useState(entrega.texto);
  const [ocupado, setOcupado] = useState<'enviar' | 'manual' | 'descartar' | 'vista' | null>(null);
  const whatsapp = linkDoWhatsApp(entrega.telefone, texto);
  const situacao = SITUACAO_DA_ENTREGA[entrega.situacao];
  const motivo = motivoDaEntrega(entrega);
  // Quem abriu o WhatsApp para este aviso só envia no app confirmando: a mesma mensagem não sai em dois canais sem querer.
  const [confirmando, setConfirmando] = useState(false);

  const fazer = (acao: NonNullable<typeof ocupado>, chamada: () => Promise<unknown>, sucesso: string) => {
    if (ocupado) return;
    setOcupado(acao);
    // Deu certo ou não (409: já resolvido, não vale mais), a lista volta do servidor.
    chamada().then(
      () => { setOcupado(null); avisar(sucesso, 'sucesso'); aoMudar(); },
      (e: unknown) => { setOcupado(null); avisar(textoDoErro(e), 'perigo'); aoMudar(); },
    );
  };

  const enviar = () => { setConfirmando(false); fazer('enviar', () => enviarEntrega(entrega.id, texto.trim()), 'Mensagem enviada.'); };

  return (
    <Cartao titulo={entrega.aluno} descricao={`${entrega.regra} · ${dataHoraParaTela(entrega.enviadaEm ?? entrega.criadaEm)}`} nivel={3} preencher style={estilos.cartao}
      aoLadoDoTitulo={entrega.aguardaEquipe ? <Selo texto="Resposta nova" tipo="atencao" /> : <Selo texto={situacao.texto} tipo={situacao.tipo} />}>
      <View style={estilos.corpo}>
        {motivo ? <Texto variante="suave">{motivo}</Texto> : null}
        {entrega.situacao === 'PENDENTE' && podeAgir ? (
          <>
            <Campo rotulo="Mensagem (revise antes de enviar)" valor={texto} aoMudar={(t) => { setTexto(t); aoEditar?.(t); }} linhas={3} maxLength={MAXIMO_DA_MENSAGEM} />
            <View style={estilos.acoes}>
              <Botao rotulo="Enviar no app" carregando={ocupado === 'enviar'} desabilitado={!texto.trim()} motivo={!texto.trim() ? 'Escreva a mensagem.' : undefined}
                aoTocar={() => (abriuWhatsapp ? setConfirmando(true) : enviar())} />
              {whatsapp ? (
                <Botao rotulo="Abrir no WhatsApp" tipo="secundario"
                  aoTocar={() => {
                    void abrirLinkExterno(whatsapp).then((abriu) => {
                      if (abriu) aoAbrirWhatsapp(); else avisar('Não foi possível abrir o WhatsApp.', 'perigo');
                    });
                  }} />
              ) : null}
              <Botao rotulo="Já contatei por fora" tipo="secundario" carregando={ocupado === 'manual'}
                aoTocar={() => fazer('manual', () => resolverEntrega(entrega.id, true), 'Marcado como contato feito por fora.')} />
              <Botao rotulo="Descartar" tipo="fantasma" carregando={ocupado === 'descartar'}
                aoTocar={() => fazer('descartar', () => resolverEntrega(entrega.id, false), 'Aviso descartado.')} />
            </View>
          </>
        ) : <Texto>{entrega.texto}</Texto>}
        <Respostas respostas={entrega.respostas} souAluno={false} />
        {entrega.situacao === 'ENVIADA' && podeAgir && entrega.respostas.length > 0 ? (
          <CaixaDeResposta rotulo={`Responder ${entrega.aluno}`}
            aoEnviar={(r) => responderEntrega(entrega.id, r).then(() => { avisar('Resposta enviada.', 'sucesso'); aoMudar(); })} />
        ) : null}
        <View style={estilos.acoes}>
          {entrega.aguardaEquipe && podeAgir ? (
            <Botao rotulo="Marcar como lida" tipo="secundario" carregando={ocupado === 'vista'}
              aoTocar={() => fazer('vista', () => marcarEntregaVista(entrega.id), 'Marcada como lida.')} />
          ) : null}
          <Botao rotulo="Abrir ficha" tipo="fantasma" aoTocar={() => router.navigate(`/treinador/alunos/${entrega.alunoId}` as Href)} />
        </View>
      </View>
      <PainelConfirmacao visivel={confirmando} titulo="Enviar também no app?"
        mensagem="Você abriu o WhatsApp para este aviso. Se já mandou por lá, marque como contato feito por fora: enviando no app, o aluno recebe nos dois."
        rotuloConfirmar="Enviar também no app" aoConfirmar={enviar} aoCancelar={() => setConfirmando(false)} />
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  cartao: { flexGrow: 1 },
  corpo: { gap: espaco(1.5) },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
});
