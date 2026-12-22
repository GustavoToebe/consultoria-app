import { useCallback, useMemo, useState } from 'react';

import {
  comCorrecoes, type Dicionario, ensinoDe, resolverDicionario, type TipoDoApelido,
} from '../../dominio/dicionarioDoColar';
import { listarApelidos, ensinarApelido, type ApelidoDto } from '../../servicos/importacaoAssistida';
import { useSessao } from '../../sessao/SessaoProvider';
import { useAviso } from '../../ui/Aviso';
import { useCarregar } from '../../ui/useCarregar';

/**
 * O dicionário da consultoria no "Trazer pronto" do treino e da dieta (A1 de 21/12): carrega os apelidos ao abrir a folha (só
 * com `ALUNO_LER`; sem acesso ou com a importação assistida fora, a leitura segue sem dicionário), junta o que o treinador
 * corrige ali mesmo e, se ele deixar "Lembrar para as próximas vezes" ligado, ensina as correções na hora de trazer
 * (`ALUNO_ALTERAR`). Só termo e nome da biblioteca vão à API: o texto colado nunca sai da tela.
 * `carregando`: ler antes disso perderia o que ela já ensinou.
 */
export function useDicionarioDoColar<T extends { id: string; nome: string }>(
  tipo: TipoDoApelido,
  chave: (texto: string) => string,
  biblioteca: readonly T[],
  achar: (nome: string, biblioteca: readonly T[]) => T | undefined,
) {
  const { pode } = useSessao();
  const { avisar } = useAviso();
  const lista = useCarregar<ApelidoDto[]>(pode('ALUNO_LER') ? 'apelidos-do-colar' : null, () => listarApelidos());
  const ensinados = useMemo(
    () => resolverDicionario(lista.dados, tipo, chave, (nome) => achar(nome, biblioteca)),
    [lista.dados, tipo, chave, biblioteca, achar],
  );
  const [corrigidos, setCorrigidos] = useState<ReadonlyMap<string, { termo: string; item: T }>>(new Map());
  const [lembrar, setLembrar] = useState(true);
  const dicionario: Dicionario<T> = useMemo(
    () => comCorrecoes(ensinados, new Map([...corrigidos].map(([k, c]) => [k, c.item] as const))),
    [ensinados, corrigidos],
  );
  const corrigir = useCallback(
    (termo: string, item: T) => setCorrigidos((antes) => new Map(antes).set(chave(termo), { termo, item })),
    [chave],
  );
  const podeEnsinar = pode('ALUNO_ALTERAR') && lista.dados !== undefined;

  /** Depois de trazer: ensina as correções (só as de itens da biblioteca da consultoria) sem segurar a tela. */
  const ensinarCorrecoes = useCallback(() => {
    if (!lembrar || !podeEnsinar) return;
    const ensinos = [...corrigidos.values()]
      .filter((c) => biblioteca.some((b) => b.id === c.item.id))
      .map((c) => ensinoDe(tipo, c.termo, c.item.nome))
      .filter((e) => e !== null);
    if (!ensinos.length) return;
    void Promise.allSettled(ensinos.map((e) => ensinarApelido(e))).then((r) => {
      if (r.some((x) => x.status === 'rejected')) avisar('Não deu para lembrar a correção para as próximas vezes; o texto foi trazido normalmente.', 'atencao');
    });
  }, [lembrar, podeEnsinar, corrigidos, biblioteca, tipo, avisar]);

  return { carregando: lista.carregando, dicionario, corrigir, corrigiu: corrigidos.size > 0, podeEnsinar, lembrar, setLembrar, ensinarCorrecoes };
}
