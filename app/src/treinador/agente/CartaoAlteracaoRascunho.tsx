import { usePathname, type Href } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import type { AlteracaoDoAgente } from '../../api/tipos';
import { linhasDaAlteracao, MOTIVO_NAO_DESFAZ, podeDesfazer, situacaoDaPublicacao, tipoDoPlano, type MensagemNaTela, type SituacaoDaPublicacao } from '../../dominio/agente';
import { abrirPlano, PERMISSOES_DO_PLANO } from '../../dominio/permissoes';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { useAgente } from './agente';
import { useIrPara } from './useIrPara';
import { usePublicarDoChat } from './usePublicarDoChat';

/**
 * O que o assistente mudou no rascunho de um plano: antes e depois, com Desfazer, Abrir rascunho e Publicar (só na última
 * alteração do plano, e só enquanto há rascunho a publicar; se a mesma resposta traz o cartão de publicação, o botão fica
 * nele). Nada vai ao aluno sem o Publicar daqui ou do editor, sempre com a confirmação. `bloqueio`: por que
 * não dá para mexer agora.
 */
export function CartaoAlteracaoRascunho({ mensagem, alteracao: a, bloqueio }: { mensagem: MensagemNaTela; alteracao: AlteracaoDoAgente; bloqueio: string | null }) {
  const agente = useAgente()!;
  const { pode } = useSessao();
  const { cores } = useTema();
  const irPara = useIrPara();
  const caminho = usePathname();
  const tipo = tipoDoPlano(a);
  const situacao = situacaoDaPublicacao(mensagem, a);
  const encerrada = a.desfeita || situacao !== 'aPublicar';
  const ultima = podeDesfazer(agente.mensagens, a);
  const motivo = bloqueio ?? (ultima ? null : MOTIVO_NAO_DESFAZ);
  const destino = abrirPlano(tipo, a.planoId, pode).href;
  const nestaTela = caminho === destino;
  const publicar = usePublicarDoChat({
    tipo, planoId: a.planoId, mensagemId: mensagem.id, destino, nestaTela,
    pergunta: 'O aluno passa a ver o rascunho inteiro deste plano, não só o que o assistente mudou.',
  });

  return (
    <Cartao titulo={`Rascunho ${tipo === 'treino' ? 'do treino' : 'da dieta'}`} nivel={3}
      aoLadoDoTitulo={a.desfeita ? <Selo texto="Desfeita" /> : seloDaPublicacao(situacao)}>
      <View role="list" style={estilos.linhas}>
        {linhasDaAlteracao(mensagem, a).map((l, i) => (
          <View key={i} role="listitem">
            {'texto' in l ? <Texto cor={a.desfeita ? 'suave' : undefined}>{l.texto}</Texto> : (
              <>
                <View style={estilos.par}>
                  <Texto variante="pequeno" style={estilos.rotulo}>Antes</Texto>
                  <Texto cor="suave" style={estilos.valor}>{l.antes}</Texto>
                </View>
                <View style={estilos.par}>
                  <Texto variante="pequeno" style={estilos.rotulo}>Depois</Texto>
                  <Texto cor={a.desfeita ? 'suave' : undefined} style={[estilos.valor, !a.desfeita && estilos.forte]}>{l.depois}</Texto>
                </View>
              </>
            )}
          </View>
        ))}
      </View>
      {bloqueio && agente.foraDoEditor.has(a.planoId) ? (
        <Texto variante="suave" cor={cores.atencao}>O editor aberto ainda mostra o rascunho de antes, porque tem alterações suas não salvas.</Texto>
      ) : null}
      {encerrada && nestaTela ? null : (
        <LinhaDeAcoes>
          {encerrada ? null : (
            <Botao rotulo="Desfazer" tipo="secundario" tamanho="pequeno" carregando={agente.desfazendo === a.id} desabilitado={motivo !== null}
              motivo={motivo ?? undefined} aoTocar={() => agente.desfazer(a)} />
          )}
          {nestaTela ? null : <Botao rotulo="Abrir rascunho" tipo="secundario" tamanho="pequeno" aoTocar={() => irPara(destino as Href)} />}
          {encerrada || motivo || !pode(PERMISSOES_DO_PLANO[tipo].publicar) || mensagem.publicacoes.some((p) => p.planoId === a.planoId) ? null : (
            <Botao rotulo="Publicar" rotuloAcessivel={`Publicar ${tipo}`} tipo="secundario" tamanho="pequeno" aoTocar={publicar.perguntar} />
          )}
        </LinhaDeAcoes>
      )}
      {publicar.painel}
    </Cartao>
  );
}

/** "Publicado" só para o clique daqui; reaberta, a conversa sabe apenas que não há mais o que publicar. */
export function seloDaPublicacao(situacao: SituacaoDaPublicacao) {
  if (situacao === 'aPublicar') return undefined;
  return situacao === 'publicado' ? <Selo texto="Publicado" tipo="sucesso" /> : <Selo texto="Nada a publicar" />;
}

const estilos = StyleSheet.create({
  linhas: { gap: espaco(1) },
  par: { flexDirection: 'row', alignItems: 'baseline', gap: espaco(1) },
  rotulo: { width: 48 },
  valor: { flex: 1, minWidth: 0 },
  forte: { fontFamily: fontes.semi },
});
