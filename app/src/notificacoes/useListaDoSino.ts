import { useState } from 'react';

import { desmarcarNotificacaoLida, listarNotificacoes, marcarNotificacaoLida, marcarTodasNotificacoesLidas } from '../api/rotas';
import type { ItemDoSino } from '../api/tipos';
import type { LinhaDoSino } from '../dominio/notificacoes';
import { useNovidades } from '../novidades/estadoDasNovidades';
import { useSessao } from '../sessao/SessaoProvider';
import { useAviso } from '../ui/Aviso';
import { useCarregar } from '../ui/useCarregar';
import { useSino } from './sino';

/** Itens por página (a API aceita de 1 a 100). */
export const POR_PAGINA = 30;
const ERRO_AO_MARCAR = 'Não deu para marcar como lida. Confira a conexão e tente de novo.';
const ERRO_AO_DESMARCAR = 'Não deu para marcar como não lida. Confira a conexão e tente de novo.';

export type AbaDoSino = 'para-voce' | 'novidades';

interface Mais { chave: string | null; itens: ItemDoSino[]; acabou: boolean; carregando: boolean; erro: boolean }
const SEM_MAIS: Mais = { chave: null, itens: [], acabou: false, carregando: false, erro: false };

export type SituacaoDaLista = 'sem-internet' | 'carregando' | 'erro' | 'pronta';

/** O que a pessoa marcou aqui, por cima do que a API trouxe: por aviso (vale sobre o resto) e "todas até" um instante. */
interface Marcas { dono: string | null; valores: ReadonlyMap<string, boolean>; todasAte: number | null }

/**
 * Os avisos do sino (painel e histórico): a primeira página da API ao abrir, as seguintes por "Carregar mais" (o cursor `antes` e
 * `antesId` do mais antigo já carregado). Marcar e desmarcar são otimistas: a linha muda na hora e volta se a API recusar, com um
 * aviso. As linhas das novidades vão ao estado único de `useNovidades`.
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
  const [marcas, setMarcas] = useState<Marcas>({ dono: null, valores: new Map(), todasAte: null });
  const minhas: Marcas = marcas.dono === dono ? marcas : { dono, valores: new Map(), todasAte: null };

  const daApi = primeira.dados ? semRepetir([...primeira.dados.itens, ...doMais.itens]) : [];
  const temMais = !!primeira.dados && (doMais.chave ? !doMais.acabou : primeira.dados.itens.length >= POR_PAGINA);
  const lida = (i: ItemDoSino) => minhas.valores.get(i.id) ?? (i.lida || (minhas.todasAte !== null && Date.parse(i.criadaEm) <= minhas.todasAte));
  const avisos = daApi.map((i) => ({ ...i, lida: lida(i) }));

  const situacao: SituacaoDaLista = !sino.online ? 'sem-internet' : primeira.erro ? 'erro' : primeira.dados ? 'pronta' : 'carregando';

  const gravarMarcas = (mudar: (m: Marcas) => Marcas) => setMarcas((atual) => mudar(atual.dono === dono ? atual : minhas));
  const gravarValor = (ids: readonly string[], valor: boolean) =>
    gravarMarcas((m) => ({ ...m, valores: new Map([...m.valores, ...ids.map((id) => [id, valor] as const)]) }));

  /** shortcut: uma chamada por aviso da linha (as iguais do mesmo dia são poucas); com dezenas por dia, rota em lote. */
  const mudarAvisos = async (ids: readonly string[], valor: boolean) => {
    if (!ids.length || !sino.online) return;
    gravarValor(ids, valor);
    sino.descontar(valor ? ids.length : -ids.length);
    const respostas = await Promise.allSettled(ids.map(valor ? marcarNotificacaoLida : desmarcarNotificacaoLida));
    const recusados = ids.filter((_, i) => respostas[i].status === 'rejected');
    if (recusados.length) {
      gravarValor(recusados, !valor);
      avisar(valor ? ERRO_AO_MARCAR : ERRO_AO_DESMARCAR, 'perigo');
    }
    sino.recontar();
  };

  const marcar = (linha: LinhaDoSino) => {
    if (linha.tipo === 'NOVIDADE') { novidades.marcarVistas(linha.naoLidas); return; }
    void mudarAvisos(linha.naoLidas, true);
  };

  const desmarcar = (linha: LinhaDoSino) => {
    const lidas = linha.ids.filter((id) => !linha.naoLidas.includes(id));
    if (linha.tipo === 'NOVIDADE') { novidades.desmarcarVistas(lidas).catch(() => avisar(ERRO_AO_DESMARCAR, 'perigo')); return; }
    void mudarAvisos(lidas, false);
  };

  /** Só a aba aberta: em "Para você" os avisos e comunicados, em "Novidades" as do app. */
  const marcarTodas = (aba: AbaDoSino) => {
    if (aba === 'novidades') { novidades.marcarVistas(novidades.naoVistas.map((n) => n.id)); return; }
    if (!sino.online) return;
    const antes = { valores: minhas.valores, todasAte: minhas.todasAte };
    gravarMarcas((m) => ({ ...m, valores: new Map(), todasAte: Date.now() }));
    sino.descontar('todas');
    marcarTodasNotificacoesLidas().then(sino.recontar, () => {
      gravarMarcas((m) => ({ ...m, ...antes }));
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
    avisos,
    situacao,
    erro: primeira.erro,
    temMais,
    carregandoMais: doMais.carregando,
    erroAoCarregarMais: doMais.erro,
    carregarMais,
    recarregar: () => setRodada((r) => r + 1),
    marcar,
    desmarcar,
    marcarTodas,
  };
}

const semRepetir = (itens: ItemDoSino[]): ItemDoSino[] => {
  const vistos = new Set<string>();
  return itens.filter((i) => (vistos.has(i.id) ? false : (vistos.add(i.id), true)));
};
