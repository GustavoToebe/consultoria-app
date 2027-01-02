import { inteiroComMilhar } from './formatos';

/**
 * Nomes dos grupos do menu lateral do treinador (N29; reorganizados em 10/12, "cada coisa mora num lugar só"), na ordem
 * em que aparecem. Configurações e Ajuda saíram dos grupos: na web moram no menu da conta (14/12); no tablet nativo, no rodapé.
 */
export const GRUPOS_DO_MENU = ['Acompanhamento', 'Conteúdo', 'Vendas', 'Gestão'] as const;
export type GrupoDoMenu = (typeof GRUPOS_DO_MENU)[number];

export interface BlocoDoMenu<T> {
  /** Sem título: itens fora de grupo (o Início, no topo). */
  grupo?: GrupoDoMenu;
  itens: T[];
}

/**
 * Junta os itens do menu por grupo, na ordem em que cada grupo aparece pela primeira vez no array e mantendo a ordem dos
 * itens dentro dele. Recebe os itens já filtrados pela permissão: grupo sem item não vira bloco (some com o título).
 * Sem `grupo` em nenhum item, devolve um bloco só, sem título (o menu fica como era).
 */
export function gruposDoMenu<T extends { grupo?: GrupoDoMenu }>(itens: readonly T[]): BlocoDoMenu<T>[] {
  const blocos: BlocoDoMenu<T>[] = [];
  for (const item of itens) {
    const bloco = blocos.find((b) => b.grupo === item.grupo);
    if (bloco) bloco.itens.push(item);
    else blocos.push({ grupo: item.grupo, itens: [item] });
  }
  return blocos;
}

/**
 * Grupos recolhidos no menu lateral aberto (D2, D5 e D9 de `docs/planos/menu-grupos-recolhiveis.md`), na ordem de
 * `GRUPOS_DO_MENU`. `ids` é a preferência `gruposRecolhidos`; `visiveis` são os grupos que têm item permitido agora (os
 * `grupo` dos blocos de `gruposDoMenu`). Id desconhecido é ignorado e grupo sem item permitido nem entra (continua sumindo).
 * Todo grupo recolhe, inclusive o da tela aberta (D9, 19/11): abrir uma tela não mexe na escolha.
 */
export function gruposRecolhidos(ids: readonly string[], visiveis: readonly (GrupoDoMenu | undefined)[]): GrupoDoMenu[] {
  return GRUPOS_DO_MENU.filter((g) => ids.includes(g) && visiveis.includes(g));
}

/**
 * Recolhe o grupo se estava aberto e abre se estava recolhido; devolve a nova lista da preferência: só grupos conhecidos,
 * sem repetir, na ordem de `GRUPOS_DO_MENU`.
 */
export function alternarGrupoRecolhido(ids: readonly string[], grupo: GrupoDoMenu): GrupoDoMenu[] {
  return GRUPOS_DO_MENU.filter((g) => (g === grupo ? !ids.includes(g) : ids.includes(g)));
}

/** O que um item do menu mostra de pendência: o mesmo formato de `ItemMenu` (`ui/Navegacao`). */
export interface SinalDoItem {
  ponto?: boolean | 'inferior';
  contagem?: { numero: number; descricao: string };
}

/**
 * O que o título de um grupo recolhido mostra (D4): `numero` é a soma das contagens dos itens, `null` quando nenhum item
 * tem contagem (ausente nunca vira zero; zero que existe soma e a tela, como no item, não o mostra); `partes` são as
 * contagens maiores que zero, para o nome acessível ("3 para revisar, 1 inscrição nova"); `ponto` vale quando algum item
 * mostraria o ponto no menu aberto (`ponto === true` e sem contagem maior que zero; `'inferior'` é só da barra do celular).
 * A tela escolhe como pintar: número se `numero > 0`, senão o ponto se `ponto`, como cada item faz.
 */
export function resumoDoGrupoRecolhido(itens: readonly SinalDoItem[]): {
  numero: number | null;
  ponto: boolean;
  partes: { numero: number; descricao: string }[];
} {
  const contagens = itens.flatMap((i) => (i.contagem ? [i.contagem] : []));
  return {
    numero: contagens.length ? contagens.reduce((soma, c) => soma + c.numero, 0) : null,
    ponto: itens.some((i) => i.ponto === true && !(i.contagem && i.contagem.numero > 0)),
    partes: contagens.filter((c) => c.numero > 0),
  };
}

/** O que decide se um item do menu é o da tela aberta: o mesmo formato de `ItemMenu` (`ui/Navegacao`). */
export interface DestinoDoItem {
  caminho: string;
  exato?: boolean;
  tambem?: readonly string[];
  tambemNoCelular?: readonly string[];
}

/**
 * O item é o da tela aberta: o caminho dele (exato na raiz da área) ou uma subpágina, uma das telas abertas a partir dele
 * (`tambem`) e, só na barra do celular (`lateral` falso), as de `tambemNoCelular`.
 */
export function itemAtivo(item: DestinoDoItem, caminho: string, lateral: boolean): boolean {
  const casa = (base: string) => caminho === base || caminho.startsWith(`${base}/`);
  return (item.exato ? caminho === item.caminho : casa(item.caminho)) || !!item.tambem?.some(casa)
    || (!lateral && !!item.tambemNoCelular?.some(casa));
}

/**
 * O que o ícone de um grupo mostra no PC minimizado (menu recolhido 18/11): `atual` quando um item dele é o da tela aberta
 * (pelos itens que estão no menu, não por `posicaoNoMenu`: na web o Perfil não é item e as telas dele acendem a conta, não
 * Configurações); `sinais` para o nome acessível (as contagens maiores que zero ou "pendência"); `ponto` quando algum item
 * mostraria o ponto no minimizado (`ponto === true`, com ou sem contagem).
 */
export function sinaisDoIconeDoGrupo(itens: readonly (DestinoDoItem & SinalDoItem)[], caminho: string): {
  atual: boolean;
  ponto: boolean;
  sinais: string[];
} {
  const ponto = itens.some((i) => i.ponto === true);
  const partes = resumoDoGrupoRecolhido(itens).partes;
  return {
    atual: itens.some((i) => itemAtivo(i, caminho, true)),
    ponto,
    sinais: partes.length ? partes.map((p) => `${inteiroComMilhar(p.numero)} ${p.descricao}`) : ponto ? ['pendência'] : [],
  };
}

/**
 * Topo do submenu flutuante do PC minimizado, alinhado ao topo do ícone do grupo e empurrado para cima o quanto for
 * preciso para não passar da altura disponível (com `folga` nas duas pontas). Sem a altura medida ainda, fica no ícone.
 */
export function topoDoSubmenu(topoDoIcone: number, alturaDoSubmenu: number | null, alturaDisponivel: number, folga = 8): number {
  if (alturaDoSubmenu === null) return Math.max(folga, topoDoIcone);
  return Math.max(folga, Math.min(topoDoIcone, alturaDisponivel - alturaDoSubmenu - folga));
}

/** Coordenada de ponteiro na viewport (em px). */
export interface Ponto {
  x: number;
  y: number;
}

/** Caixa vertical do submenu aberto na viewport (em px), usada para o corredor diagonal do ponteiro. */
export interface FaixaDoSubmenu {
  esquerda: number;
  topo: number;
  altura: number;
}

/**
 * Indica se o ponteiro indo de `origem` até `atual` segue pelo corredor diagonal rumo ao `submenu` aberto (com `folga`
 * vertical nas pontas), para não trocar de grupo ao raspar num ícone vizinho durante a travessia.
 */
export function rumoAoSubmenu(origem: Ponto, atual: Ponto, submenu: FaixaDoSubmenu, folga = 16): boolean {
  const dxTotal = submenu.esquerda - origem.x;
  const dx = atual.x - origem.x;
  if (submenu.altura <= 0 || dxTotal <= 0 || dx <= 1 || atual.x > submenu.esquerda + 4) return false;
  const t = Math.min(1, dx / dxTotal);
  const yMin = origem.y + t * (submenu.topo - folga - origem.y);
  const yMax = origem.y + t * (submenu.topo + submenu.altura + folga - origem.y);
  return atual.y >= yMin && atual.y <= yMax;
}

/** Rótulo do trilho do tablet e da barra do celular: o curto, quando existe (cerca de 10 letras cabem embaixo do ícone). */
export function rotuloCurtoDoMenu(item: { rotulo: string; rotuloCurto?: string }): string {
  return item.rotuloCurto ?? item.rotulo;
}

/** Atalhos fora dos grupos (na web, no menu da conta; no tablet nativo, no rodapé): são o nome da seção na legenda da busca. */
export type RodapeDoMenu = 'Configurações' | 'Ajuda';

/** Uma tela do menu lateral do treinador: o caminho, o grupo e as telas que se abrem a partir dela (fora do menu). */
export interface LugarNoMenu {
  caminho: string;
  /** Sem grupo: fica no topo (o Início) ou, com `rodape`, no menu da conta (web) ou no rodapé (tablet nativo). */
  grupo?: GrupoDoMenu;
  /** Atalho fora dos grupos: Configurações, Ajuda e Novidades (na web, no menu da conta) e, no tablet nativo, o Perfil (no rodapé). */
  rodape?: RodapeDoMenu;
  /** Telas sem item próprio que acendem este item e ganham o mesmo grupo na legenda da busca. */
  tambem?: readonly string[];
}

/**
 * Telas que moram em Configurações e têm rota inteira (o celular abre por ela; no PC ela devolve ao item de Configurações):
 * acendem o item Configurações (e o botão da conta, na web) e a busca as mostra em Configurações.
 */
const TELAS_DE_CONFIGURACOES = ['/treinador/equipe', '/treinador/auditoria', '/treinador/importacao', '/treinador/layouts', '/treinador/whatsapp', '/treinador/google-agenda', '/treinador/reserva-online', '/treinador/marca/dominio-de-email', '/treinador/documentos', '/treinador/regras-de-atencao', '/treinador/termos'];

/**
 * Fonte única da ordem e dos grupos do menu do treinador (D6 de `docs/planos/auditoria-ficha.md`; 10/12, um lugar só): o
 * menu lateral (`app/treinador/_layout.tsx`) e a legenda da busca global (`dominio/telas.ts`) saem daqui. Menu = trabalho do
 * dia a dia; os modelos moram no Planejamento e os ajustes em Configurações, que fica com a Ajuda no menu da conta (web). A ordem de
 * Início, Alunos, Planejamento, Biblioteca e Perfil é a da barra do celular. O Perfil só aparece no menu lateral do tablet
 * nativo (no rodapé); na web as telas da conta ficam no menu da conta.
 */
export const MENU_DO_TREINADOR: readonly LugarNoMenu[] = [
  { caminho: '/treinador' },
  { caminho: '/treinador/alunos', grupo: 'Acompanhamento' },
  { caminho: '/treinador/atualizacoes', grupo: 'Acompanhamento' },
  { caminho: '/treinador/mensagens', grupo: 'Acompanhamento' },
  { caminho: '/treinador/sem-registro', grupo: 'Acompanhamento' },
  { caminho: '/treinador/agenda', grupo: 'Acompanhamento' },
  // Só no app de computador (o filtro é do `_layout`).
  { caminho: '/treinador/tarefas', grupo: 'Acompanhamento' },
  { caminho: '/treinador/foco', grupo: 'Acompanhamento' },
  { caminho: '/treinador/comunidade', grupo: 'Acompanhamento' },
  { caminho: '/treinador/satisfacao', grupo: 'Acompanhamento' },
  { caminho: '/treinador/automacoes', grupo: 'Acompanhamento' },
  { caminho: '/treinador/planejamento', grupo: 'Conteúdo' },
  { caminho: '/treinador/biblioteca', grupo: 'Conteúdo' },
  { caminho: '/treinador/interessados', grupo: 'Vendas' },
  { caminho: '/treinador/vitrine', grupo: 'Vendas' },
  { caminho: '/treinador/posts', grupo: 'Vendas' },
  { caminho: '/treinador/financeiro', grupo: 'Gestão' },
  { caminho: '/treinador/contratos', grupo: 'Gestão' },
  { caminho: '/treinador/numeros', grupo: 'Gestão' },
  { caminho: '/treinador/configuracoes', rodape: 'Configurações', tambem: TELAS_DE_CONFIGURACOES },
  { caminho: '/treinador/ajuda', rodape: 'Ajuda' },
  // Novidades do painel ao lado da Ajuda (o que mudou no app): na busca, a seção é a da Ajuda.
  { caminho: '/treinador/novidades', rodape: 'Ajuda' },
  // As telas da conta (na web, o menu da conta no rodapé) acendem o Perfil no tablet nativo e ficam em Configurações na busca.
  { caminho: '/treinador/perfil', rodape: 'Configurações', tambem: ['/treinador/meus-dados', '/treinador/seguranca', '/treinador/ajustes', '/treinador/minha-conta', '/treinador/marca'] },
];

/**
 * Põe os itens do menu na ordem de `MENU_DO_TREINADOR` e preenche o grupo e o `tambem` de cada um. Item cujo caminho não
 * está lá é um erro de programação: falha logo, para o menu e a legenda da busca não se separarem em silêncio.
 */
export function naOrdemDoMenu<T extends { caminho: string }>(
  itens: readonly T[],
  menu: readonly LugarNoMenu[] = MENU_DO_TREINADOR,
): (T & { grupo?: GrupoDoMenu; rodape?: RodapeDoMenu; tambem?: string[] })[] {
  const posicao = (caminho: string) => {
    const i = menu.findIndex((m) => m.caminho === caminho);
    if (i < 0) throw new Error(`Item do menu fora de MENU_DO_TREINADOR: ${caminho}`);
    return i;
  };
  return [...itens]
    .sort((a, b) => posicao(a.caminho) - posicao(b.caminho))
    .map((item) => {
      const lugar = menu[posicao(item.caminho)];
      return { ...item, grupo: lugar.grupo, ...(lugar.rodape ? { rodape: lugar.rodape } : {}), ...(lugar.tambem ? { tambem: [...lugar.tambem] } : {}) };
    });
}

/** Onde uma tela fica no menu: a posição do item (dela própria ou de quem a abre) e se ela é o próprio item. */
export interface PosicaoNoMenu {
  grupo?: GrupoDoMenu;
  rodape?: RodapeDoMenu;
  /** Índice do item em `MENU_DO_TREINADOR`. */
  indice: number;
  /** `false` quando a tela só é aberta a partir do item (`tambem`) ou é uma subpágina dele. */
  propria: boolean;
}

/**
 * Lugar de um caminho do treinador no menu: o item igual a ele, senão o item que o lista em `tambem`, senão o item de que
 * ele é subpágina (o mais específico). Fora disso, `null`.
 */
export function posicaoNoMenu(caminho: string, menu: readonly LugarNoMenu[] = MENU_DO_TREINADOR): PosicaoNoMenu | null {
  const igual = menu.findIndex((m) => m.caminho === caminho);
  const lugar = (i: number, propria: boolean): PosicaoNoMenu => ({ grupo: menu[i].grupo, ...(menu[i].rodape ? { rodape: menu[i].rodape } : {}), indice: i, propria });
  if (igual >= 0) return lugar(igual, true);
  const casa = (base: string) => caminho === base || caminho.startsWith(`${base}/`);
  const porTambem = menu.findIndex((m) => m.tambem?.some(casa));
  if (porTambem >= 0) return lugar(porTambem, false);
  let melhor = -1;
  menu.forEach((m, i) => {
    if (m.caminho !== '/treinador' && casa(m.caminho) && (melhor < 0 || m.caminho.length > menu[melhor].caminho.length)) melhor = i;
  });
  return melhor >= 0 ? lugar(melhor, false) : null;
}

/**
 * Telas da conta (as do menu da conta, no rodapé do menu lateral): com elas abertas o botão da conta fica realçado.
 * Configurações, Ajuda e Novidades não entram: o cartão as acende pelos próprios atalhos (`ui/CartaoDoUsuario`, 14/12).
 */
export const TELAS_DA_CONTA: readonly string[] = ['/treinador/meus-dados', '/treinador/seguranca', '/treinador/minha-conta', '/treinador/marca', '/treinador/ajustes'];

export function naConta(caminho: string): boolean {
  return TELAS_DA_CONTA.some((t) => caminho === t || caminho.startsWith(`${t}/`));
}
