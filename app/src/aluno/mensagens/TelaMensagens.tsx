import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { marcarMensagemLida, minhasMensagens, responderMensagem } from '../../api/automacoes';
import { dataHoraParaTela } from '../../dominio/formatos';
import { CaixaDeResposta, Respostas } from '../../mensagens/Conversa';
import { espaco, LARGURA_FORMULARIO } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Cabecalho } from '../../ui/Cabecalho';
import { Cartao } from '../../ui/Cartao';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { TelaDoAluno } from '../TelaDoAluno';

/** Mensagens da consultoria (`/aluno/mensagens`, Automações): só online; a resposta é privada, só a equipe vê. */
export function TelaMensagens() {
  const { avisar } = useAviso();
  const mensagens = useCarregar('aluno-mensagens', () => minhasMensagens());
  // Abrir a tela conta como lida; cada uma uma vez só, sem recarregar (o "Nova" fica à vista nesta visita).
  const marcadas = useRef(new Set<string>());
  useEffect(() => {
    for (const m of mensagens.dados ?? []) {
      if (m.lida || marcadas.current.has(m.id)) continue;
      marcadas.current.add(m.id);
      marcarMensagemLida(m.id).catch(() => marcadas.current.delete(m.id));
    }
  }, [mensagens.dados]);

  return (
    <TelaDoAluno bordas={['top']}>
      <View style={estilos.coluna}>
        <Cabecalho titulo="Mensagens" descricao="Recados da sua consultoria. O que você responder só a equipe vê." />
        {mensagens.erro ? (
          <MensagemErro texto={`Não foi possível carregar as mensagens. ${textoDoErro(mensagens.erro)}`} erro={mensagens.erro} tentarDeNovo={mensagens.recarregar} />
        ) : !mensagens.dados ? <Esqueleto texto="Carregando as mensagens" cartoes={2} />
          : mensagens.dados.length === 0 ? <Vazio texto="Nenhuma mensagem por enquanto." />
            : mensagens.dados.map((m) => (
              <Cartao key={m.id} titulo={dataHoraParaTela(m.enviadaEm)} nivel={3} aoLadoDoTitulo={m.lida ? undefined : <Selo texto="Nova" tipo="atencao" />}>
                <View style={estilos.corpo}>
                  <Texto>{m.texto}</Texto>
                  <Respostas respostas={m.respostas} souAluno />
                  <CaixaDeResposta rotulo="Sua resposta"
                    aoEnviar={(r) => responderMensagem(m.id, r).then(() => { avisar('Resposta enviada.', 'sucesso'); mensagens.recarregar(); })} />
                </View>
              </Cartao>
            ))}
      </View>
    </TelaDoAluno>
  );
}

const estilos = StyleSheet.create({
  coluna: { width: '100%', maxWidth: LARGURA_FORMULARIO, alignSelf: 'center', gap: espaco(3) },
  corpo: { gap: espaco(1.5) },
});
