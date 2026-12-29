import { useEffect, useRef } from 'react';

import { listarItensGoogleAgenda, obterGoogleAgenda, sincronizarGoogleAgenda } from '../../api/rotas';
import type { ConexaoGoogleAgenda } from '../../api/tipos';
import { estaLigada } from '../../dominio/googleAgenda';
import { useSessao } from '../../sessao/SessaoProvider';
import { esquecerDaSessao, gravarNaSessao, lerDaSessao, useCarregarDaSessao } from '../../ui/cacheDaSessao';

/** No prefixo da Agenda: ao abrir a Agenda, o guardado há mais de 3 s é revalidado junto com ela. */
export const CHAVE_DA_CONEXAO = 'agenda:google';
const CHAVE_DOS_ITENS = 'agenda:google-itens';

/** Toda resposta com a conexão passa por aqui: a Agenda, os formulários e a tela do Google leem a mesma. */
export function guardarConexao(c: ConexaoGoogleAgenda) {
  gravarNaSessao(CHAVE_DA_CONEXAO, c);
  esquecerDaSessao(CHAVE_DOS_ITENS);
}

/** A conexão do próprio membro; sem a chave do servidor ou sem `AGENDA_LER`, nada é pedido. */
export function useConexaoGoogle(ligar = true): ConexaoGoogleAgenda | undefined {
  const { pode, googleAgendaHabilitado } = useSessao();
  return useCarregarDaSessao(ligar && googleAgendaHabilitado && pode('AGENDA_LER') ? CHAVE_DA_CONEXAO : null, obterGoogleAgenda).dados;
}

/** Quais itens estão no Google (o ícone e o "Edite no Google"). Falhou: a agenda aparece sem a marca, e a API recusa a edição. */
export function useItensDoGoogle() {
  const conexao = useConexaoGoogle();
  const ligada = estaLigada(conexao?.situacao);
  const itens = useCarregarDaSessao(ligada ? CHAVE_DOS_ITENS : null, listarItensGoogleAgenda);
  return { conexao, ligada, itens: ligada ? itens.dados : undefined, recarregarItens: itens.recarregar };
}

/**
 * Ao abrir a Agenda, traz o que mudou no Google por trás da tela (a API não chama o Google duas vezes em 30 s). A falha fica
 * calada aqui: a tela do Google Agenda mostra a última, com o código. `aoTrazer` só roda se uma leitura nova entrou.
 */
export function useSincronizarAoAbrir(ligada: boolean, aoTrazer: () => void) {
  const { offline } = useSessao();
  const trazer = useRef(aoTrazer);
  useEffect(() => { trazer.current = aoTrazer; });
  useEffect(() => {
    if (!ligada || offline) return undefined;
    let vivo = true;
    const antes = lerDaSessao<ConexaoGoogleAgenda>(CHAVE_DA_CONEXAO)?.sincronizadoEm;
    sincronizarGoogleAgenda().then((c) => {
      if (!vivo) return;
      gravarNaSessao(CHAVE_DA_CONEXAO, c);
      if (c.sincronizadoEm !== antes) trazer.current();
    }, () => undefined);
    return () => { vivo = false; };
  }, [ligada, offline]);
}
