import { router } from 'expo-router';

import { plural } from '../../../dominio/formatos';
import { Botao } from '../../../ui/Botao';
import { Alerta } from '../../../ui/Estados';
import { usePendentesDeLigacao } from './usePendentesDeLigacao';

/** Acima da lista de exercícios da Biblioteca, só quando há o que ligar. Se a busca falhar, não aparece: a lista não depende dela. */
export function AvisoSemLigacao() {
  const { pendentes, linhas } = usePendentesDeLigacao();
  const total = pendentes.dados?.nomes.length ?? 0;
  if (!total) return null;
  const comSugestao = linhas?.filter((l) => l.sugestao).length ?? 0;
  return (
    <Alerta tom="atencao" titulo={plural(total, 'exercício sem ligação com a biblioteca', 'exercícios sem ligação com a biblioteca')}
      texto={`Foram digitados no treino e ficam sem recorde e sem gráfico.${comSugestao ? ` ${comSugestao === 1 ? '1 já tem' : `${comSugestao} já têm`} sugestão.` : ''}`}>
      <Botao rotulo="Conferir e ligar" tipo="secundario" aoTocar={() => router.push('/treinador/biblioteca/sem-ligacao')} style={{ alignSelf: 'flex-start' }} />
    </Alerta>
  );
}
