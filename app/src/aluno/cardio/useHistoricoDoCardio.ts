import { cardiosDoAluno } from '../../api/rotas';
import { DESDE_SEMPRE } from '../../dominio/evolucaoDoCardio';
import { useAluno } from '../../offline/AlunoProvider';
import { cardiosLidosDoServidor, fundirCardios } from '../../offline/cardiosDoServidor';
import { useCarregar } from '../../ui/useCarregar';
import { useRecarregarAoResponder } from '../../ui/useRecarregarAoResponder';
import { useHojeEmBrasilia } from '../useDiaDeHoje';

/**
 * Todos os cardios do aluno: os do servidor com os do aparelho por cima (o removido no aparelho sai). `completo` é nulo enquanto
 * não chegou tudo (sem internet, carregando ou com falha): recorde só se diz com ele.
 */
export function useHistoricoDoCardio(ativo = true) {
  const hoje = useHojeEmBrasilia();
  const { cardiosNoAparelho, online } = useAluno();
  const { dados, erro, recarregar } = useCarregar(ativo && online ? `cardio-evolucao:${hoje}` : null, () => cardiosDoAluno(DESDE_SEMPRE, hoje));
  useRecarregarAoResponder(erro, recarregar);
  return { completo: dados ? fundirCardios(cardiosNoAparelho, cardiosLidosDoServidor(dados)).filter((c) => !c.removido) : null, erro, recarregar };
}
