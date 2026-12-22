import type { Page, Route } from '@playwright/test';

import type { ItemDoSino } from '../src/api/tipos';
import { erroApi, json, type PedidoFalso, type RespostasApi } from './api-falsa';

/**
 * Apoio dos e2e do sino (`sino-do-treinador.spec.ts` e `sino-do-aluno.spec.ts`): a API falsa de `/notificacoes` com o estado
 * em memória, como o servidor (contagem, lista do mais novo ao mais antigo com o cursor `antes` + `antesId`, marcar uma e
 * todas). Só dados fictícios; as datas saem de "agora" para os grupos "Hoje" e "Ontem" existirem em qualquer dia.
 */
/**
 * O sino no canto de cima à direita de todo cabeçalho do treinador (N4, 21/12, `ContextoDoTopo`): a borda direita do
 * cabeçalho é a dele, e as ações terminam antes. O nome muda com as não lidas.
 */
export const sinoDoTopo = (page: Page) => page.getByRole('button', { name: /^Notificações$|notificaç(ão|ões) não lidas?$/ });
/** O mesmo sino, para o `evaluate` que sobe a árvore até a caixa que o contém (o bloco da tela, não só a linha do título). */
export const SELETOR_DO_SINO = '[aria-label="Notificações"], [aria-label*="notificaç"]';

const MIN = 60_000;
export const haMinutos = (m: number) => new Date(Date.now() - m * MIN).toISOString();

export const aviso = (id: string, extra: Partial<ItemDoSino> = {}): ItemDoSino => ({
  id, origem: 'NOTIFICACAO', tipo: 'PLANO_LIBERADO', titulo: 'Plano liberado', texto: 'Um plano novo foi publicado.', corpo: null,
  destino: null, urgente: false, criadaEm: haMinutos(5), lida: false, ...extra,
});

export const comunicado = (id: string, extra: Partial<ItemDoSino> = {}): ItemDoSino => aviso(id, {
  origem: 'COMUNICADO', tipo: 'COMUNICADO', titulo: 'Manutenção programada fictícia', texto: 'O app fica fora do ar por alguns minutos.',
  corpo: '## O que muda\n\n- Nada se perde\n- Os **registros** feitos sem internet sobem depois\n\n![Imagem fictícia](https://exemplo.invalid/a.png)\n\nMais em [nosso site](https://exemplo.invalid/ajuda).',
  criadaEm: haMinutos(60 * 26), ...extra,
});

export function servidorDoSino(inicial: ItemDoSino[], falhas: { lista?: boolean; contagem?: boolean } = {}) {
  const itens = inicial.map((i) => ({ ...i }));
  const marcadas: string[] = [];
  let todas = 0;
  const naoLidas = () => itens.filter((i) => !i.lida).length;
  const api: RespostasApi = {
    'GET /notificacoes/contagem': falhas.contagem ? erroApi(500, 'Erro interno.') : (_p: PedidoFalso, route: Route) => json(route, { naoLidas: naoLidas() }),
    'GET /notificacoes': falhas.lista ? erroApi(500, 'Erro interno.') : (p: PedidoFalso, route: Route) => {
      const limite = Number(p.busca.get('limite') ?? 30);
      const antes = p.busca.get('antes');
      const antesId = p.busca.get('antesId');
      const ordenados = [...itens].sort((a, b) => b.criadaEm.localeCompare(a.criadaEm) || b.id.localeCompare(a.id));
      const depois = antes === null ? ordenados : ordenados.filter((i) => i.criadaEm < antes || (i.criadaEm === antes && antesId !== null && i.id < antesId));
      return json(route, { itens: depois.slice(0, limite), naoLidas: naoLidas(), novidades: null });
    },
    'POST /notificacoes/{id}/lida': (p: PedidoFalso, route: Route) => {
      const id = p.caminho.split('/')[2];
      const item = itens.find((i) => i.id === id);
      if (!item) return json(route, erroApi(404, 'Não encontrado.', 'NAO_ENCONTRADO').corpo, 404);
      item.lida = true;
      marcadas.push(id);
      return route.fulfill({ status: 204 });
    },
    'POST /notificacoes/lidas': (_p: PedidoFalso, route: Route) => {
      todas += 1;
      for (const i of itens) i.lida = true;
      return route.fulfill({ status: 204 });
    },
  };
  return { api, itens, marcadas, todas: () => todas };
}

export const painel = (page: Page) => page.getByRole('dialog', { name: 'Notificações' });
