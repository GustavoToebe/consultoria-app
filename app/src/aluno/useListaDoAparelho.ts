import { useCallback, useEffect, useRef, useState } from 'react';

import type { EscolhasDeOpcao, PeriodoDaLista } from '../dominio/listaDeCompras';
import {
  comMarcacoes,
  estadoDaVersao,
  marcacoesDoPeriodo,
  normalizarListaSalva,
  type ListaDeComprasSalva,
  type MarcacoesDoPeriodo,
} from '../dominio/listaDeComprasDoAluno';
import { useAluno } from '../offline/AlunoProvider';
import type { RepositorioLocal } from '../offline/repositorioLocal';

type Guarda = Pick<RepositorioLocal, 'lerListaDeCompras' | 'salvarListaDeCompras'>;

/**
 * Estado da lista de compras do aluno guardado no aparelho (documento `listaDeCompras` do `RepositorioLocal`): período e
 * opções escolhidos, comprados, ajustes e itens avulsos da versão `versaoId`. Grava a cada mudança; versão diferente da
 * guardada começa do zero e, na primeira mudança, substitui o documento. Nada vai à API.
 */
export function useListaDoAparelho(versaoId: string) {
  return useLista(versaoId, useAluno().repositorio);
}

/**
 * A mesma lista só na memória, para o "Ver como o aluno" do treinador (15/12): não lê nem grava nada no aparelho (o
 * `RepositorioLocal` é do aluno logado, e a prévia nem monta o `AlunoProvider`) e some ao fechar a prévia. Quem chama a
 * mantém acima da tela da lista, para período e opções sobreviverem à volta para a dieta.
 */
export function useListaNaMemoria() {
  return useLista('previa', null);
}

export type EstadoDaListaDeCompras = ReturnType<typeof useLista>;

/** `guarda` nula: começa vazia, já pronta, e só muda na memória. */
function useLista(versaoId: string, guarda: Guarda | null) {
  /** `undefined` = ainda lendo do aparelho. */
  const [salva, setSalva] = useState<ListaDeComprasSalva | null | undefined>(guarda ? undefined : null);
  // O último gravado, para duas mudanças seguidas (marcar dois itens rápido) não partirem do mesmo estado antigo.
  const ultima = useRef<ListaDeComprasSalva | null>(null);

  useEffect(() => {
    if (!guarda) return;
    let viva = true;
    guarda
      .lerListaDeCompras()
      .then((v) => normalizarListaSalva(v))
      .catch(() => null)
      .then((lida) => {
        if (!viva) return;
        ultima.current = lida;
        setSalva(lida);
      });
    return () => {
      viva = false;
    };
  }, [guarda]);

  const gravar = useCallback(
    (mudar: (estado: ListaDeComprasSalva) => ListaDeComprasSalva) => {
      const novo = mudar(estadoDaVersao(ultima.current, versaoId));
      ultima.current = novo;
      setSalva(novo);
      // Falha ao gravar no aparelho não trava a tela: a marca vale até sair dela.
      if (guarda) void guarda.salvarListaDeCompras(novo).catch(() => undefined);
    },
    [guarda, versaoId],
  );

  const estado = estadoDaVersao(salva ?? null, versaoId);
  const periodo = estado.periodo;
  return {
    carregando: salva === undefined,
    periodo,
    escolhas: estado.escolhas,
    marcacoes: marcacoesDoPeriodo(estado, periodo),
    escolherPeriodo: (p: PeriodoDaLista) => gravar((e) => ({ ...e, periodo: p })),
    escolherOpcoes: (escolhas: EscolhasDeOpcao) => gravar((e) => ({ ...e, escolhas })),
    /** Muda as marcações do período em uso, ou de `noPeriodo` (o "Desfazer" volta ao período em que a ação foi feita). */
    mudarMarcacoes: (mudar: (m: MarcacoesDoPeriodo) => MarcacoesDoPeriodo, noPeriodo?: PeriodoDaLista) =>
      gravar((e) => {
        const p = noPeriodo ?? e.periodo;
        return comMarcacoes(e, p, mudar(marcacoesDoPeriodo(e, p)));
      }),
  };
}
