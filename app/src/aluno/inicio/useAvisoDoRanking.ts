import { router, useFocusEffect } from 'expo-router';
import { ListOrdered } from 'lucide-react-native';
import { useCallback, useRef, useState } from 'react';

import { marcarAvisoDoRankingVisto, obterResumoDaGamificacao, participarDoRanking } from '../../api/gamificacao';
import { TEXTO_DO_AVISO_DO_RANKING } from '../../dominio/gamificacao';
import { useAluno } from '../../offline/AlunoProvider';
import { useSessao } from '../../sessao/SessaoProvider';
import { useAviso } from '../../ui/Aviso';
import { textoDoErro } from '../../ui/erros';
import { useCarregar } from '../../ui/useCarregar';
import type { Aviso } from './CartaoDeAviso';

const [TITULO, DETALHE] = TEXTO_DO_AVISO_DO_RANKING.split('. ');

/**
 * "Você está no ranking" no topo do Início, uma vez por aluno (quem decide é a API: elegível, participando e ainda não visto,
 * em qualquer aparelho). "Ver ranking" marca como visto; "Não quero aparecer" tira do ranking, o que também marca. Não tem
 * "×": some com uma das duas escolhas. Só online; lê de novo quando a aba ganha o foco, porque preencher a data de nascimento
 * na Conta faz o aviso nascer e sair pelo ranking o encerra.
 */
export function useAvisoDoRanking(): Aviso | null {
  const { online } = useAluno();
  const { retornoHabilitado } = useSessao();
  const { avisar } = useAviso();
  const [saindo, setSaindo] = useState(false);
  // shortcut: segunda leitura do resumo no Início (o `CartaoDaPatente` faz a dele); uma só quando ele receber a carga por prop.
  const { dados, definir, recarregar } = useCarregar(online && retornoHabilitado ? 'aviso-do-ranking' : null, () => obterResumoDaGamificacao());
  // O primeiro foco é a própria montagem, que já busca.
  const montou = useRef(false);
  useFocusEffect(useCallback(() => {
    if (montou.current) recarregar();
    montou.current = true;
  }, [recarregar]));

  if (!online || !retornoHabilitado || !dados?.avisoDoRanking) return null;
  const encerrar = () => definir({ ...dados, avisoDoRanking: false });
  return {
    testID: 'aviso-do-ranking',
    titulo: TITULO,
    detalhe: DETALHE,
    Icone: ListOrdered,
    cor: 'acao',
    acao: {
      rotulo: 'Ver ranking',
      aoTocar: () => {
        encerrar();
        // Marcar falhou: o aviso volta na próxima leitura, nada se perde.
        marcarAvisoDoRankingVisto().catch(() => undefined);
        router.push('/aluno/conquistas?aba=ranking');
      },
    },
    outraAcao: {
      rotulo: 'Não quero aparecer',
      carregando: saindo,
      aoTocar: () => {
        setSaindo(true);
        participarDoRanking(false).then(
          () => { encerrar(); avisar('Você saiu do ranking. Para voltar, abra Conquistas › Ranking.', 'sucesso'); },
          (erro: unknown) => avisar(textoDoErro(erro), 'perigo'),
        ).finally(() => setSaindo(false));
      },
    },
  };
}
