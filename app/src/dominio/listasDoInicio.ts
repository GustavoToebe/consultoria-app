import type { PaginaInadimplentes } from '../api/financeiroTipos';
import type { PaginaDeAtualizacoes } from '../api/tipos';
import { caminhoAtualizacaoTreinador } from './atualizacao';
import { dataSemAnoCorrente } from './datasRelativas';
import { diasParaTela, nomeDoInadimplente } from './inadimplentesPorAluno';
import { inteiroComMilhar as milhares } from './formatos';
import type { DestinoDoCartao } from './painelDoInicio';

/**
 * Listas com nomes dentro dos blocos do Início (D7 de `docs/planos/sem-faixa-vazia-por-dentro-08-12.md`, 08/12): só na tela
 * alta e larga, onde os blocos ocupam 6 colunas e sobra altura embaixo deles (3440×1440, e também 2560×1440). "Para revisar",
 * "Sem registro há N dias", "A renovar" e "Vencidas" mostram os primeiros nomes, com teto de linhas e "Ver todos (N)", que abre
 * a Folha ou a lista que o cartão já abre. Em 1280, 1366, 1920 e no celular nada muda (D6): `linhas` é 0 e nem o pedido sai.
 */

/** Só com a grade inteira: 6 colunas (a largura do painel a partir de ~1916 px). Com menos, os blocos já descem a tela. */
export const COLUNAS_DAS_LISTAS = 6;
/** Altura visível mínima (px): o Chrome num 3440×1440 deixa ~1300 de página; 2560×1080 e 1920×1080 ficam bem abaixo. */
export const ALTURA_MINIMA_DAS_LISTAS = 1150;
/** O que os blocos já ocupam sem as listas (cabeçalho, Próximo passo e os cartões de duas linhas de blocos), em px. */
const ALTURA_DOS_BLOCOS = 1000;
/** Altura de uma linha da lista (alvo de toque de 44 e o divisor de 1). */
const ALTURA_DA_LINHA = 45;
/** Menos que isto não vale a lista (o cartão já diz o número); mais que isto vira rolagem num bloco só. */
const MINIMO_DE_LINHAS = 3;
export const TETO_DE_LINHAS = 8;

/**
 * Quantas linhas cada lista dos blocos mostra (0 = sem lista). Depende só da altura visível, das colunas e do tamanho do texto,
 * nunca da altura medida dos blocos: a lista mudaria a medida, a medida mudaria a lista e os blocos trocariam de coluna.
 */
export function linhasNasListasDoInicio({ alturaVisivel, colunas, fatorTexto = 1 }: { alturaVisivel: number; colunas: number; fatorTexto?: number }): number {
  if (colunas < COLUNAS_DAS_LISTAS || !(alturaVisivel >= ALTURA_MINIMA_DAS_LISTAS)) return 0;
  const cabem = Math.floor((alturaVisivel - ALTURA_DOS_BLOCOS * fatorTexto) / (ALTURA_DA_LINHA * fatorTexto));
  return cabem < MINIMO_DE_LINHAS ? 0 : Math.min(TETO_DE_LINHAS, cabem);
}

/** Uma linha: o nome, o que fica à direita ("9 dias", "em 3 dias") e o destino (ficha ou revisão). */
export interface ItemDaListaDoBloco {
  chave: string;
  nome: string;
  direita: string | null;
  /** Nome da linha inteira para o leitor de tela. */
  falado: string;
  href: string;
}

export interface ListaDoBloco {
  /** O que a lista é ("Para revisar"): a linha pequena de cima e o nome da lista para o leitor de tela. */
  rotulo: string;
  itens: ItemDaListaDoBloco[];
  /** "Ver todos (34)" quando há mais do que as linhas mostram; abre a Folha ou a lista do cartão. */
  verTodos: { rotulo: string; destino: DestinoDoCartao } | null;
  /** A consulta da lista falhou (os cartões continuam certos): "A lista não carregou." no lugar das linhas. */
  falhou: boolean;
}

export const TEXTO_LISTA_NAO_CARREGOU = 'A lista não carregou.';

/**
 * Corta a lista nas `linhas` e põe o "Ver todos (N)" quando sobra. `null` sem linhas ou sem itens (o cartão já diz o número e abre a lista).
 * `total` é o da API (pode passar do que veio na página); nunca fica abaixo do que veio.
 */
export function listaDoBloco(rotulo: string, itens: readonly ItemDaListaDoBloco[], total: number, linhas: number, verTodos: DestinoDoCartao): ListaDoBloco | null {
  // Página sem itens (mesmo com total) não vira um rótulo com só o "Ver todos": o cartão já abre a lista.
  if (linhas <= 0 || itens.length === 0) return null;
  const n = Math.max(total, itens.length);
  const mostrados = itens.slice(0, linhas);
  return { rotulo, itens: mostrados, falhou: false, verTodos: n > mostrados.length ? { rotulo: `Ver todos (${milhares(n)})`, destino: verTodos } : null };
}

/** A lista que falhou: só o rótulo e o aviso (o "Atualizar" do bloco busca de novo). */
export const listaQueFalhou = (rotulo: string): ListaDoBloco => ({ rotulo, itens: [], verTodos: null, falhou: true });

/** "Para revisar": `GET /atualizacoes/pagina?situacao=PARA_REVISAR` (mais antiga primeiro); a linha abre a revisão, na fila certa. */
export function itensParaRevisar(p: Pick<PaginaDeAtualizacoes, 'itens'>, meus: boolean, hoje: string): ItemDaListaDoBloco[] {
  return p.itens.map((a) => {
    const nome = a.nomeAluno ?? 'Aluno';
    const data = dataSemAnoCorrente(a.dataAtualizacao, hoje);
    return {
      chave: a.pastaId ?? a.id ?? a.alunoId, nome, direita: data,
      falado: `${nome}, atualização de ${data}. Abrir a revisão`,
      href: caminhoAtualizacaoTreinador(a, { situacao: 'PARA_REVISAR', meus }),
    };
  });
}

/** "Vencidas": quem deve (`GET /financeiro/inadimplentes/por-aluno`, a página que o cartão já pede), com o maior atraso; sem valor. */
export function itensVencidas(p: Pick<PaginaInadimplentes, 'itens'>): ItemDaListaDoBloco[] {
  return p.itens.map((i) => {
    const nome = nomeDoInadimplente(i);
    const atraso = diasParaTela(i.maiorAtrasoDias);
    return {
      chave: i.alunoId, nome, direita: atraso,
      falado: `${nome}, atraso de ${atraso}. Abrir a ficha`,
      href: `/treinador/alunos/${encodeURIComponent(i.alunoId)}?aba=ficha`,
    };
  });
}
