import { router } from 'expo-router';
import { HeartPulse } from 'lucide-react-native';

import { ALVO_TOQUE } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { useEmPrevia } from '../../ui/emPrevia';
import { CAMINHO_DO_CARDIO } from './alvoDoCardio';

/** Altura da linha do título de seção: o alvo de 44 passa dela sem empurrar o cartão de baixo. */
const NA_LINHA_DO_TITULO = { marginVertical: (22 - ALVO_TOQUE) / 2 };

/**
 * "Cardio" do Início e do Treino: abre a casa do cardio, mesmo sem plano publicado; some na prévia do treinador.
 * `noTituloDaSecao`: desenho pequeno ao lado do título (Início), sem desalinhar o topo das colunas no computador.
 */
export function BotaoDoCardio({ noTituloDaSecao = false }: { noTituloDaSecao?: boolean }) {
  if (useEmPrevia()) return null;
  return (
    <Botao
      rotulo="Cardio"
      tipo="acao"
      Icone={HeartPulse}
      tamanho={noTituloDaSecao ? 'pequeno' : undefined}
      style={noTituloDaSecao ? NA_LINHA_DO_TITULO : undefined}
      aoTocar={() => router.push(CAMINHO_DO_CARDIO)}
    />
  );
}
