import { catalogoParaLigar, ligacoesPendentes, listarExercicios } from '../../../api/rotas';
import { linhasDaLigacao } from '../../../dominio/ligarExercicios';
import { sugestorDaLigacao } from '../../../dominio/sugestaoDaLigacao';
import { listarApelidos } from '../../../servicos/importacaoAssistida';
import { useSessao } from '../../../sessao/SessaoProvider';
import { useCarregarDaSessao } from '../../../ui/cacheDaSessao';
import { CHAVE_DOS_EXERCICIOS } from '../../plano/cacheDosPlanos';

const respondeu = (c: { carregando: boolean; dados?: unknown }) => !c.carregando || c.dados !== undefined;

/**
 * Os nomes sem ligação com a sugestão de cada um, para a tela e o aviso da Biblioteca. As listas da sugestão só são pedidas
 * quando há nome pendente, e as linhas só saem quando todas responderam: antes disso elas trocariam de cartão. O
 * `GET /exercicios` só traz os ativos; o catálogo é só de quem pode criar na biblioteca. Catálogo ou Dicionário com erro só
 * tiram sugestões; sem a biblioteca não há o que sugerir (`biblioteca.erro`).
 */
export function usePendentesDeLigacao() {
  const { pode } = useSessao();
  const pendentes = useCarregarDaSessao(pode('TREINO_PUBLICAR') ? 'ligacoes-pendentes' : null, ligacoesPendentes, { validade: 0 });
  const nomes = pendentes.dados?.nomes;
  const ha = !!nomes?.length;
  const biblioteca = useCarregarDaSessao(ha && pode('BIBLIOTECA_LER') ? CHAVE_DOS_EXERCICIOS : null, () => listarExercicios(), { validade: 0 });
  const catalogo = useCarregarDaSessao(ha && pode('BIBLIOTECA_ALTERAR') ? 'ligacoes-catalogo' : null, catalogoParaLigar);
  const apelidos = useCarregarDaSessao(ha && pode('ALUNO_LER') ? 'ligacoes-dicionario' : null, listarApelidos, { validade: 0 });

  const sugerir = biblioteca.dados && respondeu(catalogo) && respondeu(apelidos)
    ? sugestorDaLigacao({ biblioteca: biblioteca.dados, catalogo: catalogo.dados ?? [], apelidos: apelidos.dados })
    : null;
  const linhas = nomes && !ha ? [] : nomes && sugerir ? linhasDaLigacao(nomes, sugerir) : undefined;
  return { pendentes, biblioteca, catalogo, linhas };
}
