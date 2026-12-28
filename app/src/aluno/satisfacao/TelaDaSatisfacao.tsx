import { router } from 'expo-router';
import { CircleCheck, WifiOff } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { pesquisaPendente } from '../../api/satisfacao';
import { useAluno } from '../../offline/AlunoProvider';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_LEITURA_DO_ALUNO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { Tela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';
import { textoDoErro } from '../../ui/erros';
import { useCarregar } from '../../ui/useCarregar';
import { FormularioDaSatisfacao } from './FormularioDaSatisfacao';

type Fim = 'enviada' | 'indisponivel';

// `replace`: o voltar do navegador não volta para a pesquisa já fechada.
const voltarAoInicio = () => router.replace('/aluno');
const VOLTAR = { rotulo: 'Voltar ao início', aoTocar: voltarAoInicio };

/**
 * `/aluno/satisfacao`: a pesquisa de satisfação do convite aberto, só online (lê `GET /aluno/satisfacao/pendente` ao abrir;
 * cair a rede depois não fecha o formulário). Estados: sem internet, carregando, erro, nenhuma pendente, os passos,
 * agradecimento e "não está mais disponível" (404/409 no envio). Sempre com a saída para o Início.
 */
export function TelaDaSatisfacao() {
  const { online } = useAluno();
  const { usuario } = useSessao();
  const [fim, setFim] = useState<Fim | null>(null);
  const chave = online && usuario ? `satisfacao-pendente:${usuario.id}` : null;
  const pendente = useCarregar(chave, () => pesquisaPendente());
  const dados = pendente.dados;

  let corpo;
  if (fim === 'enviada') corpo = <Agradecimento />;
  else if (fim === 'indisponivel') {
    corpo = <Vazio titulo="Esta avaliação não está mais disponível" texto="Ela já foi respondida ou o prazo para responder acabou." acao={VOLTAR} />;
  } else if (!dados && !online) {
    corpo = <Vazio Icone={WifiOff} titulo="Sem internet" texto="A avaliação precisa de internet. Conecte-se e abra de novo." acao={VOLTAR} />;
  } else if (pendente.erro && !dados) {
    corpo = <MensagemErro texto={textoDoErro(pendente.erro)} erro={pendente.erro} tentarDeNovo={pendente.recarregar} acao={VOLTAR} />;
  } else if (!dados) corpo = <Esqueleto texto="Carregando a avaliação" />;
  else if (!dados.disponivel) {
    corpo = <Vazio titulo="Nenhuma avaliação pendente" texto="Quando a sua consultoria pedir uma avaliação, ela aparece no Início." acao={VOLTAR} />;
  } else {
    corpo = <FormularioDaSatisfacao key={dados.conviteId} areas={dados.areas} aoEnviado={() => setFim('enviada')}
      aoIndisponivel={() => setFim('indisponivel')} />;
  }

  return (
    <Tela largura={LARGURA_LEITURA_DO_ALUNO} rolar={false} bordas={['top']}>
      <Cabecalho titulo="Avaliar a consultoria" voltar="/aluno" />
      {corpo}
    </Tela>
  );
}

function Agradecimento() {
  const { cores } = useTema();
  return (
    <View style={estilos.fim} testID="satisfacao-enviada" accessibilityLiveRegion="polite">
      <CircleCheck size={32} color={cores.sucesso} aria-hidden />
      <Texto variante="subtitulo" nivel={2} style={estilos.centro}>Obrigado pela avaliação!</Texto>
      <Texto variante="suave" style={estilos.centro}>Sua consultoria vai ler as suas respostas.</Texto>
      {/* O formulário sumiu com o foco dentro: o foco vai para a única ação que sobra. */}
      <Botao rotulo="Voltar ao início" aoTocar={voltarAoInicio} style={estilos.botao} autoFocus />
    </View>
  );
}

const estilos = StyleSheet.create({
  fim: { alignItems: 'center', justifyContent: 'center', gap: espaco(1.5), padding: espaco(4) },
  centro: { textAlign: 'center' },
  botao: { alignSelf: 'center', marginTop: espaco(1) },
});
