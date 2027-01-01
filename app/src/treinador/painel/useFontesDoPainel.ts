import { useCallback, useEffect, useMemo, useRef } from 'react';

import {
  contagensInscricoes,
  listarAtualizacoesPagina,
  listarInadimplentes,
  painelFinanceiro,
  painelTreinador,
  recordesDaSemana,
  trocasPendentes,
} from '../../api/rotas';
import { avisosDeNotaNoTreino } from '../../api/avisosDeNota';
import { listarFilaDeValidacao } from '../../api/comunidade';
import { painelDaSatisfacao } from '../../api/satisfacao';
import { chaveDaConsulta, fonteDaConsulta, type ConsultaDoPainel, type Fonte, type FontesDoPainel } from '../../dominio/painelDoInicio';
import { copiaDoInicio } from '../../offline/copiaDoInicio';
import { useCarregar } from '../../ui/useCarregar';

type Escopo = 'todos' | 'meus';
type Vaga = `${ConsultaDoPainel['fonte']}:${Escopo}`;

/**
 * Cada consulta mora numa vaga fixa (fonte + Todos/Meus): os hooks não podem ficar num laço, e duas consultas com a mesma
 * `chaveDaConsulta` caem na mesma vaga (uma chamada só). Dentro de uma vaga as consultas só diferem por `dias` e pelo
 * período, que são os mesmos para todos os blocos.
 */
function vagaDe(c: ConsultaDoPainel): Vaga {
  return `${c.fonte}:${c.meus ? 'meus' : 'todos'}`;
}

function buscar(c: ConsultaDoPainel): Promise<unknown> {
  switch (c.fonte) {
    case 'painel': return painelTreinador(c.meus, c.dias);
    case 'interessados': return contagensInscricoes({ meus: c.meus });
    case 'recordes': return recordesDaSemana(c.meus);
    case 'trocas': return trocasPendentes(c.meus);
    case 'notas': return avisosDeNotaNoTreino(c.meus, c.dias);
    case 'satisfacao': return painelDaSatisfacao({ de: c.de, ate: c.ate });
    case 'inadimplentes': return listarInadimplentes({ meus: c.meus });
    case 'revisar': return listarAtualizacoesPagina('PARA_REVISAR', 0, c.meus);
    case 'validacao': return listarFilaDeValidacao();
    case 'financeiro': return painelFinanceiro({ de: c.de, ate: c.ate, meus: c.meus });
  }
}

/** Uma vaga: busca a consulta pedida (ou nada, com `null`). */
function useVaga(c: ConsultaDoPainel | undefined, aoVoltar: boolean) {
  const r = useCarregar<unknown>(c ? chaveDaConsulta(c) : null, () => (c ? buscar(c) : Promise.resolve(null)), { aoVoltar, copia: copiaDoInicio });
  return { ...r, ligada: !!c };
}

/**
 * As consultas do painel inteiro (todos os blocos visíveis, o Próximo passo e os Primeiros passos), sem repetir. Devolve a
 * `Fonte` de cada consulta, os dados crus (para as Folhas) e o "atualizar" de um bloco (só as vagas dele) ou de tudo.
 */
export function useFontesDoPainel(consultas: readonly ConsultaDoPainel[], aoVoltar = false) {
  const porVaga = useMemo(() => {
    const m = new Map<Vaga, ConsultaDoPainel>();
    for (const c of consultas) if (!m.has(vagaDe(c))) m.set(vagaDe(c), c);
    return m;
  }, [consultas]);

  const vagas: Record<Vaga, ReturnType<typeof useVaga>> = {
    'painel:todos': useVaga(porVaga.get('painel:todos'), aoVoltar),
    'painel:meus': useVaga(porVaga.get('painel:meus'), aoVoltar),
    'interessados:todos': useVaga(porVaga.get('interessados:todos'), aoVoltar),
    'interessados:meus': useVaga(porVaga.get('interessados:meus'), aoVoltar),
    'recordes:todos': useVaga(porVaga.get('recordes:todos'), aoVoltar),
    'recordes:meus': useVaga(porVaga.get('recordes:meus'), aoVoltar),
    'trocas:todos': useVaga(porVaga.get('trocas:todos'), aoVoltar),
    'trocas:meus': useVaga(porVaga.get('trocas:meus'), aoVoltar),
    'notas:todos': useVaga(porVaga.get('notas:todos'), aoVoltar),
    'notas:meus': useVaga(porVaga.get('notas:meus'), aoVoltar),
    'satisfacao:todos': useVaga(porVaga.get('satisfacao:todos'), aoVoltar),
    'satisfacao:meus': useVaga(porVaga.get('satisfacao:meus'), aoVoltar),
    'inadimplentes:todos': useVaga(porVaga.get('inadimplentes:todos'), aoVoltar),
    'inadimplentes:meus': useVaga(porVaga.get('inadimplentes:meus'), aoVoltar),
    'revisar:todos': useVaga(porVaga.get('revisar:todos'), aoVoltar),
    'revisar:meus': useVaga(porVaga.get('revisar:meus'), aoVoltar),
    'validacao:todos': useVaga(porVaga.get('validacao:todos'), aoVoltar),
    'validacao:meus': useVaga(porVaga.get('validacao:meus'), aoVoltar),
    'financeiro:todos': useVaga(porVaga.get('financeiro:todos'), aoVoltar),
    'financeiro:meus': useVaga(porVaga.get('financeiro:meus'), aoVoltar),
  };

  const fonte = <T>(c: ConsultaDoPainel): Fonte<T> => {
    const v = vagas[vagaDe(c)];
    if (!v.ligada) return { situacao: 'carregando' };
    return fonteDaConsulta<T>({ dados: v.dados as T | undefined, erro: v.erro, carregando: v.carregando });
  };

  /** A Folha do Início usa isto: dado de outra chave não entra na lista. Os cartões continuam com `fonte`. */
  const dadosDeOutraChave = (c: ConsultaDoPainel) => vagas[vagaDe(c)].dadosDeOutraChave;

  /** As fontes de um bloco, no formato de `montarBloco`. */
  const fontesDe = (cs: readonly ConsultaDoPainel[]): FontesDoPainel => {
    const f: Record<string, Fonte<unknown>> = {};
    for (const c of cs) f[c.fonte] = fonte(c);
    return f as FontesDoPainel;
  };

  // Cada vaga pelo nome, nunca pela posição numa lista. O ref acompanha o render (as funções `recarregar` do
  // `useCarregar` são estáveis) e deixa o `recarregar` daqui estável também.
  const vagasAtuais = useRef(vagas);
  useEffect(() => {
    vagasAtuais.current = vagas;
  });
  const recarregar = useCallback((cs: readonly ConsultaDoPainel[]) => {
    for (const vaga of new Set(cs.map(vagaDe))) vagasAtuais.current[vaga].recarregar();
  }, []);

  /** De quando é o dado mais antigo na tela (só no app de computador, que guarda o Início). */
  const datas = Object.values(vagas).flatMap((v) => (v.ligada && v.em ? [v.em] : []));
  const atualizadoEm = datas.length ? Math.min(...datas) : undefined;

  return { fonte, dadosDeOutraChave, fontesDe, recarregar, atualizadoEm };
}
