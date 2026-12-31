import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { marcarPrimeiroPasso, primeirosPassos } from '../../api/rotas';
import type { MarcaDosPrimeirosPassos } from '../../api/tipos';
import { fonteDaConsulta } from '../../dominio/painelDoInicio';
import { dispensar, montarPrimeirosPassos, temPrimeirosPassos, type ContextoDosPassos, type PrimeirosPassos } from '../../dominio/primeirosPassos';
import { useSessao } from '../../sessao/SessaoProvider';
import { useAviso } from '../../ui/Aviso';
import { textoDoErro } from '../../ui/erros';
import { useCarregar } from '../../ui/useCarregar';
import { usePrimeirosPassosGuardados } from './usePrimeirosPassosGuardados';

/** O que a sessão diz de quem vê os passos (o Início e a Ajuda). */
export function useContextoDosPassos(): ContextoDosPassos {
  const { pode, perfilEquipe, soAlunosProprios, pagamentosHabilitados, contratosHabilitados, funcionalidadesDoPlano } = useSessao();
  return { pode, administrador: !!perfilEquipe?.acessoTotal, soAlunosProprios, pagamentosHabilitados, contratosHabilitados, funcionalidades: funcionalidadesDoPlano };
}

/** Sem resposta do servidor o que vale é o aparelho: a marca é só um guia e nunca segura a navegação. */
const semEsperar = (marca: MarcaDosPrimeirosPassos | 'DISPENSADO') => void marcarPrimeiroPasso(marca).catch(() => undefined);

/**
 * Os Primeiros passos do Início. `situacao`: `carregando` (nem o bloco nem o Próximo passo, para não piscar), `aberto`, `concluido`
 * ("Tudo pronto para atender") ou `fora` (dispensado, terminado numa visita anterior, perfil sem passos, ou a consulta falhou: é só
 * um guia, então o Próximo passo assume). Terminou agora: fica até a pessoa sair do Início e não volta na visita seguinte.
 * `ligado` falso (no teste grátis o cartão do teste é o guia): nada é lido nem gravado.
 */
export function usePrimeirosPassos(ligado = true, aoVoltar = false) {
  const { usuario } = useSessao();
  const contexto = useContextoDosPassos();
  const { avisar } = useAviso();
  const { estado, gravar, releer } = usePrimeirosPassosGuardados(usuario?.id ?? null);
  const [terminouAgora, setTerminouAgora] = useState(false);
  const [conferindo, setConferindo] = useState(false);
  const tem = temPrimeirosPassos(contexto);
  const noInicio = ligado && tem && !!estado && (!estado.dispensado || terminouAgora);
  const carregar = useCarregar(noInicio ? 'inicio:primeiros-passos' : null, primeirosPassos, { aoVoltar });
  const recarregar = carregar.recarregar;
  const fonte = fonteDaConsulta(carregar);
  const dados = noInicio && fonte.situacao === 'pronta' && Array.isArray(fonte.dados.feitos) && (!fonte.dados.dispensado || terminouAgora) ? fonte.dados : null;
  const passos: PrimeirosPassos | null = dados && estado ? montarPrimeirosPassos(contexto, dados, estado.conferidos) : null;

  const terminou = !!passos?.concluido && !estado?.reaberto;
  if (terminou && !terminouAgora) setTerminouAgora(true);
  // Uma vez por término: gravar deixa `dispensado` verdadeiro e isto volta a falso.
  const guardarTermino = terminouAgora && !!estado && !estado.dispensado;
  useEffect(() => {
    if (!guardarTermino) return;
    gravar(dispensar);
    semEsperar('DISPENSADO');
  }, [guardarTermino, gravar]);
  useFocusEffect(useCallback(() => () => setTerminouAgora(false), []));

  const situacao = passos ? (passos.concluido ? 'concluido' as const : 'aberto' as const)
    : (ligado && tem && !estado) || (noInicio && fonte.situacao === 'carregando') ? 'carregando' as const : 'fora' as const;

  return {
    situacao, passos, conferindo,
    recarregar: useCallback(() => { releer(); recarregar(); }, [releer, recarregar]),
    /** Abrir a tela de um passo sem dado próprio já conta como conferido: na volta ele aparece feito. */
    aoAbrir: (marca: MarcaDosPrimeirosPassos | undefined) => { if (marca) semEsperar(marca); },
    conferir: (marca: MarcaDosPrimeirosPassos) => {
      setConferindo(true);
      marcarPrimeiroPasso(marca).then(recarregar, (erro: unknown) => avisar(textoDoErro(erro), 'perigo')).finally(() => setConferindo(false));
    },
    dispensar: () => {
      gravar(dispensar);
      semEsperar('DISPENSADO');
      setTerminouAgora(false);
    },
  };
}
