import type { ItemDoMarketplace, LojaDoMarketplace, MarcaDaLoja, PaginaDaVitrine } from '../api/vitrineTipos';
import type { PlataformaDoApp } from './financeiro';
import { centavosParaTela, plural } from './formatos';
import { linkDaLoja } from './loja';
import { NOME_DA_VITRINE_DE_CONSULTORIAS } from './produto';
import { comoMostrarItem, MOTIVO_SO_DIGITAL_NA_LISTA, type RascunhoDoItem } from './vitrine';

/**
 * Lista pública de consultorias (F3 de `docs/planos/vitrine-e-loja.md`; "marketplace" só por dentro, em texto de tela é
 * `NOME_DA_VITRINE_DE_CONSULTORIAS`; na página pública, a aba Loja de `/profissionais`): o que mostrar de cada item por plataforma
 * (D6, `comoMostrarItem`) e os textos do treinador. A compra continua na página de cada consultoria (`/loja/<codigo>`).
 */

// ---- Caminho e paginação ----

/** Rota da página da consultoria dentro do app (a compra acontece lá). */
export const caminhoDaLoja = (codigo: string): string => linkDaLoja(codigo, '');

/** Quantas consultorias a tela pede por página (o padrão da API; ela corta em 100). */
export const LOJAS_POR_PAGINA = 30;

// ---- O que a lista mostra de cada consultoria e item ----

/** Itens de cada consultoria no cartão da lista; os outros (até 30) ficam na página dela. */
export const ITENS_POR_CONSULTORIA = 3;

/** Os primeiros itens (na ordem do treinador) e a frase do que ficou de fora, ou `null` se couberam todos. */
export function itensDoCartao<T>(itens: readonly T[]): { visiveis: T[]; restantes: string | null } {
  const fora = itens.length - ITENS_POR_CONSULTORIA;
  return { visiveis: itens.slice(0, ITENS_POR_CONSULTORIA), restantes: fora > 0 ? `Mais ${plural(fora, 'item', 'itens')} na página` : null };
}

export interface ItemDoMarketplaceParaMostrar {
  id: string;
  nome: string;
  descricao: string | null;
  /** Mostrar a foto (o item tem e a plataforma deixa); a imagem vem de `caminhoDaFotoDaLoja(codigoDaLoja, id, fotoAtualizadaEm)`. */
  foto: boolean;
  fotoAtualizadaEm: string | null;
  /** O preço vigente ("R$ 99,00"); nulo no celular (D6) ou sem preço: nada na tela, nunca "—", zero nem "grátis". */
  preco: string | null;
}

/** O item da lista nesta plataforma: no celular o digital mostra só foto, nome e descrição; na web, também o preço. */
export function itemDoMarketplaceParaMostrar(item: ItemDoMarketplace, plataforma: PlataformaDoApp): ItemDoMarketplaceParaMostrar {
  const como = comoMostrarItem(item.tipo, plataforma);
  return {
    id: item.id,
    nome: item.nome,
    descricao: como.descricao ? item.descricao?.trim() || null : null,
    foto: como.foto && item.temFoto,
    fotoAtualizadaEm: item.fotoAtualizadaEm,
    preco: como.preco && item.precoVigenteCentavos != null ? centavosParaTela(item.precoVigenteCentavos) : null,
  };
}

export interface LojaDoMarketplaceParaMostrar {
  /** Código da página da loja: vai em `caminhoDaFotoDaLoja` de cada item. */
  codigo: string;
  nome: string;
  marca: MarcaDaLoja;
  /** `/loja/<codigo>`, para navegar dentro do app. */
  caminho: string;
  itens: ItemDoMarketplaceParaMostrar[];
}

export const lojaDoMarketplaceParaMostrar = (loja: LojaDoMarketplace, plataforma: PlataformaDoApp): LojaDoMarketplaceParaMostrar => ({
  codigo: loja.codigo,
  nome: loja.marca.nome,
  marca: loja.marca,
  caminho: caminhoDaLoja(loja.codigo),
  itens: loja.itens.map((i) => itemDoMarketplaceParaMostrar(i, plataforma)),
});

// ---- Texto da aba ----

/** Sem falar em compra nem preço: a mesma frase vale na web e no celular (D6). */
export const TEXTO_DO_TOPO_DA_LISTA = 'Itens digitais de consultorias de treino e dieta. Abra a página de cada uma para ver todos.';

// ---- Textos do treinador ----

const lista = NOME_DA_VITRINE_DE_CONSULTORIAS.toLowerCase();

/** Rótulo dos dois interruptores (da consultoria e do item). */
export const ROTULO_DA_LISTA = `Aparece na ${lista}`;

export const AVISO_DE_DEMORA_NA_LISTA = 'Mudanças levam até 1 minuto para aparecer na lista.';

export interface InterruptorDaLista {
  /** A chave da plataforma está ligada (`marketplaceHabilitado` da sessão); sem ela o interruptor some, mas o corpo continua levando o valor que veio da API. */
  visivel: boolean;
  /** Falso: não dá para ligar (o `motivo` explica). */
  habilitado: boolean;
  motivo: string | null;
  rotulo: string;
  /** O que o interruptor faz e o que a lista exige, sempre visível. */
  explicacao: string;
  /** Com o interruptor ligado mas sem aparecer na lista, o porquê; `null` = vai aparecer (depois do minuto do cache). */
  semEfeito: string | null;
}

/**
 * Interruptor da consultoria (cartão da página pública). Nunca fica travado: o PUT aceita ligar com a página desligada, e travar
 * prenderia quem ligou antes. `pagina` nulo = ainda não carregou: tratado como sem configuração.
 */
export function interruptorDaListaDaConsultoria(pagina: PaginaDaVitrine | null | undefined, marketplaceHabilitado: boolean): InterruptorDaLista {
  const paginaNoAr = !!pagina?.paginaLigada && !!pagina.codigo;
  return {
    visivel: marketplaceHabilitado,
    habilitado: true,
    motivo: null,
    rotulo: ROTULO_DA_LISTA,
    explicacao: `Mostra a sua consultoria e os itens digitais que você marcar na ${lista}. Precisa da página pública ligada. A compra continua na sua página. ${AVISO_DE_DEMORA_NA_LISTA}`,
    semEfeito: pagina?.noMarketplace && !paginaNoAr ? 'Sem efeito enquanto a página pública estiver desligada.' : null,
  };
}

/** O aviso depois de gravar a participação da consultoria. */
export const avisoDaListaDaConsultoria = (pagina: Pick<PaginaDaVitrine, 'noMarketplace'>): string =>
  `Participação na ${lista} ${pagina.noMarketplace ? 'ligada' : 'desligada'}.`;

/** A consultoria está na lista: participa e a página dela está no ar (o que a API exige, fora a suspensão e ter um item marcado). */
export const consultoriaNaLista = (pagina: PaginaDaVitrine): boolean => pagina.noMarketplace && pagina.paginaLigada;

/**
 * Interruptor do item (Folha do item). Só o item digital pode ser marcado (`motivo`); para aparecer ele também precisa estar ativo,
 * estar na página pública e a consultoria participar da lista (`naLista` = `consultoriaNaLista` da configuração). O
 * rascunho vem da tela, então o aviso acompanha o que a pessoa acabou de mexer.
 */
export function interruptorDoItemNaLista(
  r: Pick<RascunhoDoItem, 'tipo' | 'ativo' | 'naPaginaPublica' | 'noMarketplace'>,
  marketplaceHabilitado: boolean,
  naLista: boolean,
): InterruptorDaLista {
  const digital = r.tipo === 'DIGITAL';
  let semEfeito: string | null = null;
  if (r.noMarketplace && digital) {
    if (!r.ativo) semEfeito = 'Sem efeito enquanto o item estiver inativo.';
    else if (!r.naPaginaPublica) semEfeito = 'Sem efeito enquanto o item não aparecer na página pública.';
    else if (!naLista) semEfeito = `Sem efeito enquanto a consultoria não aparecer na ${lista}.`;
  }
  return {
    visivel: marketplaceHabilitado,
    habilitado: digital,
    motivo: digital ? null : MOTIVO_SO_DIGITAL_NA_LISTA,
    rotulo: ROTULO_DA_LISTA,
    explicacao: `Mostra este item na ${lista}. Só aparece se for digital, estiver ativo e estiver na página pública. ${AVISO_DE_DEMORA_NA_LISTA}`,
    semEfeito,
  };
}
