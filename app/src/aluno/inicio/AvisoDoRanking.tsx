import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';

import { marcarAvisoDoRankingVisto, obterResumoDaGamificacao, participarDoRanking } from '../../api/gamificacao';
import { TEXTO_DO_AVISO_DO_RANKING } from '../../dominio/gamificacao';
import { lembretePodeAbrir } from '../../dominio/passeio';
import { useAluno } from '../../offline/AlunoProvider';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { textoDoErro } from '../../ui/erros';
import { MensagemErro } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { usePasseio } from '../../ui/Passeio';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';

/**
 * A tela do aviso do ranking, no Início, uma vez por aluno (quem decide é a API: elegível, participando e ainda não visto, em
 * qualquer aparelho). É ela aparecer que grava o visto, e só então os colegas passam a ver o aluno. "Ver ranking" e "Não quero
 * aparecer" têm o mesmo peso. Só online, depois do passeio e fora de comemoração e de treino em andamento (`ocupado`).
 */
export function AvisoDoRanking({ ocupado }: { ocupado: boolean }) {
  const { online } = useAluno();
  const { retornoHabilitado } = useSessao();
  const { situacao: passeio } = usePasseio();
  const { avisar } = useAviso();
  // shortcut: segunda leitura do resumo no Início (o `CartaoDaPatente` faz a dele); uma só quando ele receber a carga por prop.
  const { dados, recarregar } = useCarregar(online && retornoHabilitado ? 'aviso-do-ranking' : null, () => obterResumoDaGamificacao());
  const [focado, setFocado] = useState(false);
  // O primeiro foco é a própria montagem, que já busca; os outros releem (a data preenchida na Conta faz o aviso nascer).
  const montou = useRef(false);
  useFocusEffect(useCallback(() => {
    setFocado(true);
    if (montou.current) recarregar();
    montou.current = true;
    return () => setFocado(false);
  }, [recarregar]));

  // Fica aberta até a escolha, mesmo depois que a API passa a responder que o aviso já foi visto.
  const [etapa, setEtapa] = useState<'esperando' | 'aberta' | 'encerrada'>('esperando');
  if (etapa === 'esperando' && focado && !ocupado && online && retornoHabilitado && dados?.avisoDoRanking && lembretePodeAbrir(passeio)) {
    setEtapa('aberta');
  }
  const visivel = etapa === 'aberta' && focado;

  // Vista = desenhada na tela e com o app à frente. Se gravar falhar, a tela volta na próxima abertura.
  const [desenhada, setDesenhada] = useState(false);
  const gravado = useRef(false);
  useEffect(() => {
    if (!visivel || !desenhada) return;
    const gravar = (app: string) => {
      if (app === 'background' || gravado.current) return;
      gravado.current = true;
      marcarAvisoDoRankingVisto().catch(() => { gravado.current = false; });
    };
    gravar(AppState.currentState);
    const assinatura = AppState.addEventListener('change', gravar);
    return () => assinatura.remove();
  }, [visivel, desenhada]);

  const [saindo, setSaindo] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  if (etapa === 'esperando') return null;
  const fechar = () => setEtapa('encerrada');
  const verRanking = () => {
    fechar();
    router.push('/aluno/conquistas?aba=ranking');
  };
  const sair = () => {
    setSaindo(true);
    setErro(null);
    participarDoRanking(false).then(
      () => { fechar(); avisar('Você saiu do ranking. Para voltar, abra Conquistas › Ranking.', 'sucesso'); },
      setErro,
    ).finally(() => setSaindo(false));
  };
  return (
    <Folha visivel={visivel} titulo="Você está no ranking" aoFechar={fechar}
      statusDoRodape={erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} /> : undefined}
      rodape={<>
        <Botao rotulo="Não quero aparecer" tipo="secundario" carregando={saindo} aoTocar={sair} style={estilos.escolha} />
        <Botao rotulo="Ver ranking" tipo="secundario" aoTocar={verRanking} style={estilos.escolha} />
      </>}>
      <View testID="aviso-do-ranking" style={estilos.texto} onLayout={() => setDesenhada(true)}>
        <Texto>{TEXTO_DO_AVISO_DO_RANKING}</Texto>
        <Texto variante="suave">{'"Não quero aparecer" tira do ranking seu nome, XP e posição. Para o perfil mostrar só o nome, reserve-o em Meu perfil.'}</Texto>
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  texto: { gap: espaco(1.5) },
  // Mesma largura no computador; no celular o rodapé já as empilha cheias.
  escolha: { minWidth: 200 },
});
