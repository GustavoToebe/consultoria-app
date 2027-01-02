import { useState } from 'react';

import { ErroApi } from '../../api/cliente';
import { buscarConversasDoWhatsApp, conversasDoWhatsApp } from '../../api/rotas';
import type { ConversaResumo, FiltroDasConversas, PaginaDeConversas } from '../../api/tipos';
import { juntarPrimeiraPagina, juntarProximaPagina, type ListaDeConversas, trocarNaLista } from '../../dominio/mensagens';
import { useCarregar } from '../../ui/useCarregar';
import { usePeriodico } from './usePeriodico';

/** A lista muda menos que a conversa aberta: a primeira página é relida a cada 15 s com a tela à vista. */
const INTERVALO = 15_000;

/**
 * A lista do filtro, ou o resultado da busca (`termo`), sempre em dia. Falha ao reler mantém o que está na tela
 * (`semAtualizar`); recusa do servidor (permissão retirada, recurso desligado) apaga.
 */
export function useListaDeConversas(filtro: FiltroDasConversas, termo: string, aberta: string | null) {
  const chave = termo ? `busca:${termo}` : `filtro:${filtro}`;
  const primeira = useCarregar<PaginaDeConversas>(chave, () => (termo ? buscarConversasDoWhatsApp(termo) : conversasDoWhatsApp(filtro)));
  usePeriodico(INTERVALO, primeira.recarregar);
  const [lista, setLista] = useState<(ListaDeConversas & { chave: string; pagina: PaginaDeConversas }) | null>(null);
  const [mais, setMais] = useState<{ chave: string; buscando: boolean; erro?: unknown } | null>(null);

  // Ajuste durante o render: cada resposta nova da primeira página entra na lista uma vez.
  if (primeira.dados && !primeira.dadosDeOutraChave && primeira.dados !== lista?.pagina) {
    setLista({ ...juntarPrimeiraPagina(lista?.chave === chave ? lista : null, primeira.dados, aberta), chave, pagina: primeira.dados });
  }
  const recusada = primeira.erro instanceof ErroApi && primeira.erro.status >= 400 && primeira.erro.status < 500;
  const naTela = recusada ? null : lista;

  const carregarMais = async () => {
    if (!lista?.cursor || lista.chave !== chave || mais?.buscando) return;
    setMais({ chave, buscando: true });
    try {
      const pagina = await conversasDoWhatsApp(filtro, lista.cursor);
      setLista((l) => (l?.chave === chave ? { ...l, ...juntarProximaPagina(l, pagina) } : l));
      setMais(null);
    } catch (erro) {
      setMais({ chave, buscando: false, erro });
    }
  };

  const daChave = mais?.chave === chave ? mais : null;
  return {
    conversas: naTela?.conversas,
    temMais: naTela?.chave === chave && naTela.cursor !== null,
    carregandoMais: daChave?.buscando === true,
    erroDeMais: daChave?.erro,
    carregarMais: () => void carregarMais(),
    erro: naTela ? undefined : primeira.erro,
    semAtualizar: !!naTela && !!primeira.erro,
    /** As linhas na tela são as escondidas (não abrem): vale o que está à vista, não o filtro recém-tocado. */
    escondidas: naTela?.chave === 'filtro:ESCONDIDAS',
    /** O que está na tela ainda é do filtro ou da busca de antes. */
    trocando: !!naTela && naTela.chave !== chave,
    recarregar: primeira.recarregar,
    trocar: (c: ConversaResumo) => setLista((l) => (l ? { ...l, ...trocarNaLista(l, c) } : l)),
    tirar: (id: string) => setLista((l) => (l ? { ...l, conversas: l.conversas.filter((c) => c.id !== id) } : l)),
  };
}
