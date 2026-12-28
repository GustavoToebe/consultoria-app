import { router } from 'expo-router';
import { Plus } from 'lucide-react-native';

import { ALVO_TOQUE } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { useEmPrevia } from '../../ui/emPrevia';
import { CAMINHO_REGISTRAR } from './alvoDoCardio';

/** Altura da linha do título de seção: o alvo de 44 passa dela sem empurrar o cartão de baixo. */
const NA_LINHA_DO_TITULO = { marginVertical: (22 - ALVO_TOQUE) / 2 };

/**
 * "+ Registrar cardio" do Início e do Treino: vale mesmo sem plano publicado; some na prévia do treinador.
 * `noTituloDaSecao`: desenho pequeno ao lado do título (Início), sem desalinhar o topo das colunas no computador.
 */
export function BotaoRegistrarCardio({ noTituloDaSecao = false }: { noTituloDaSecao?: boolean }) {
  if (useEmPrevia()) return null;
  return (
    <Botao
      rotulo="Registrar cardio"
      tipo="acao"
      Icone={Plus}
      tamanho={noTituloDaSecao ? 'pequeno' : undefined}
      style={noTituloDaSecao ? NA_LINHA_DO_TITULO : undefined}
      aoTocar={() => router.push(CAMINHO_REGISTRAR as '/aluno')}
    />
  );
}
