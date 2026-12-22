import { useState } from 'react';

import { listarNotificacoes, marcarNotificacaoLida, marcarTodasNotificacoesLidas } from '../api/rotas';
import type { ItemDoSino } from '../api/tipos';
import { ehNovidade, mesclarComNovidades, novidadesNaJanela } from '../dominio/notificacoes';
import { useNovidades } from '../novidades/estadoDasNovidades';
import { useSessao } from '../sessao/SessaoProvider';
import { useAviso } from '../ui/Aviso';
import { useCarregar } from '../ui/useCarregar';
import { useSino } from './sino';

/** Itens por página (a API aceita de 1 a 100). */
export const POR_PAGINA = 30;
const PREFIXO_DA_NOVIDADE = 'novidade:';
const ERRO_AO_MARCAR = 'Não deu para marcar como lida. Confira a conexão e tente de novo.';

interface Mais { chave: string | null; itens: ItemDoSino[]; acabou: boolean; carregando: boolean; erro: boolean }
const SEM_MAIS: Mais = { chave: null, itens: [], acabou: false, carregando: false, erro: false };

export type SituacaoDaLista = 'sem-internet' | 'carregando' | 'erro' | 'pronta';

/**
 * A lista do sino (painel e histórico): a primeira página da API ao abrir, as seguintes por "Carregar mais" (o cursor `antes` e
 * `antesId` do mais antigo já carregado), com as novidades do treinador misturadas pela data (do estado único de `useNovidades`). Marcar é
 * otimista: o item fica lido na hora e volta se a API recusar, com um aviso.
 */
export function useListaDoSino(ativa: boolean) {
  const { usuario } = useSessao();
  const sino = useSino();
  const novidades = useNovidades();
  const { avisar } = useAviso();
  const dono = usuario?.id ?? null;
  const [rodada, setRodada] = useState(0);
  const chave = ativa && dono && sino.online ? `sino-lista:${dono}:${rodada}` : null;
  const primeira = useCarregar(chave, () => listarNotificacoes({ limite: POR_PAGINA }));
  const [mais, setMais] = useState<Mais>(SEM_MAIS);
  // As páginas seguintes valem só para a carga em que foram pedidas (recarregar começa de novo).
  const doMais = mais.chave === chave ? mais : SEM_MAIS;
  const [marcas, setMarcas] = useState<{ dono: string | null; ids: ReadonlySet<string>; todasAte: number | null }>({ dono: null, ids: new Set(), todasAte: null });
  const minhas = marcas.dono === dono ? marcas : { dono, ids: new Set<string>(), todasAte: null };

  const daApi = primeira.dados ? semRepetir([...primeira.dados.itens, ...doMais.itens]) : [];
  const temMais = !!primeira.dados && (doMais.chave ? !doMais.acabou : primeira.dados.itens.length >= POR_PAGINA);
  const lidaAqui = (i: ItemDoSino) => minhas.ids.has(i.id) || (minhas.todasAte !== null && Date.parse(i.criadaEm) <= minhas.todasAte);
  const estado = novidades.estado;
  // Com a API fora, as novidades (que vêm do app) ainda aparecem: erro parcial, não tela vazia.
  const comNovidades = !!estado && (!!primeira.dados || !!primeira.erro);
  const novidadesDaJanela = comNovidades ? novidadesNaJanela(novidades.lista, temMais ? daApi.at(-1)?.criadaEm ?? null : null) : [];
  const itens = mesclarComNovidades(daApi.map((i) => (!i.lida && lidaAqui(i) ? { ...i, lida: true } : i)), novidadesDaJanela, estado?.vistas ?? new Set());

  const situacao: SituacaoDaLista = !sino.online ? 'sem-internet' : primeira.erro ? 'erro' : primeira.dados ? 'pronta' : 'carregando';

  const gravarMarcas = (mudar: (m: typeof minhas) => typeof minhas) => setMarcas((atual) => mudar(atual.dono === dono ? atual : minhas));

  const marcar = (item: ItemDoSino) => {
    if (item.lida || !sino.online) return;
    if (ehNovidade(item)) {
      novidades.marcarVistas([item.id.slice(PREFIXO_DA_NOVIDADE.length)]);
      return;
    }
    gravarMarcas((m) => ({ ...m, ids: new Set([...m.ids, item.id]) }));
    sino.descontar(1);
    marcarNotificacaoLida(item.id).then(sino.recontar, () => {
      gravarMarcas((m) => ({ ...m, ids: new Set([...m.ids].filter((id) => id !== item.id)) }));
      sino.recontar();
      avisar(ERRO_AO_MARCAR, 'perigo');
    });
  };

  const marcarTodas = () => {
    if (!sino.online) return;
    const antes = minhas.todasAte;
    gravarMarcas((m) => ({ ...m, todasAte: Date.now() }));
    sino.descontar('todas');
    const vistas = novidades.naoVistas.map((n) => n.id);
    if (vistas.length) novidades.marcarVistas(vistas);
    marcarTodasNotificacoesLidas().then(sino.recontar, () => {
      gravarMarcas((m) => ({ ...m, todasAte: antes }));
      sino.recontar();
      avisar(ERRO_AO_MARCAR, 'perigo');
    });
  };

  const carregarMais = () => {
    const ultimo = daApi.at(-1);
    if (!chave || !ultimo || doMais.carregando) return;
    const deQual = chave;
    setMais({ ...doMais, chave: deQual, carregando: true, erro: false });
    listarNotificacoes({ limite: POR_PAGINA, antes: ultimo.criadaEm, antesId: ultimo.id }).then(
      (r) => setMais((m) => (m.chave !== deQual ? m : { chave: deQual, itens: [...m.itens, ...r.itens], acabou: r.itens.length < POR_PAGINA, carregando: false, erro: false })),
      () => setMais((m) => (m.chave !== deQual ? m : { ...m, carregando: false, erro: true })),
    );
  };

  return {
    itens,
    situacao,
    erro: primeira.erro,
    temMais,
    carregandoMais: doMais.carregando,
    erroAoCarregarMais: doMais.erro,
    carregarMais,
    recarregar: () => setRodada((r) => r + 1),
    marcar,
    marcarTodas,
  };
}

const semRepetir = (itens: ItemDoSino[]): ItemDoSino[] => {
  const vistos = new Set<string>();
  return itens.filter((i) => (vistos.has(i.id) ? false : (vistos.add(i.id), true)));
};
