import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { ehMac, focoEmCampo, type AlvoDoTeclado } from '../dominio/atalhosDoMenu';
import { sistemaDesktop } from '../plataforma/ambiente';

export type CategoriaDeAtalho = 'geral' | 'navegacao' | 'editores' | 'janelas';

export type IdAtalhoDesktop =
  | 'busca-global'
  | 'buscar-na-tela'
  | 'salvar-rascunho'
  | 'imprimir-pdf'
  | 'nova-aba'
  | 'reabrir-aba'
  | 'proxima-aba'
  | 'aba-anterior'
  | 'aba-1'
  | 'aba-2'
  | 'aba-3'
  | 'aba-4'
  | 'aba-5'
  | 'aba-6'
  | 'aba-7'
  | 'aba-8'
  | 'aba-9'
  | 'fechar-janela'
  | 'desfazer'
  | 'refazer'
  | 'nova-janela'
  | 'zoom-mais'
  | 'zoom-menos'
  | 'zoom-reset'
  | 'tela-cheia'
  | 'guia-atalhos'
  | 'cancelar'
  | 'ir-inicio'
  | 'ir-alunos'
  | 'ir-agenda'
  | 'ir-biblioteca'
  | 'ir-financeiro'
  | 'confirmar-item';

export interface CombinacaoDeTeclas {
  /** Tecla principal normalizada (ex.: 'k', 's', 'escape', 'enter', '/', 'f1', '1'). */
  tecla: string;
  /** Ctrl no Windows/Linux ou Cmd (Meta) no macOS. */
  primario?: boolean;
  shift?: boolean;
  alt?: boolean;
}

export interface DefinicaoDeAtalho {
  id: IdAtalhoDesktop;
  categoria: CategoriaDeAtalho;
  rotulo: string;
  descricao: string;
  /** Combinação padrão no Windows/Linux. */
  windows: CombinacaoDeTeclas;
  /** Combinação padrão no macOS (quando difere da de Windows). */
  macos?: CombinacaoDeTeclas;
  /** Combinações alternativas aceitas na mesma ação (ex.: F1 para o guia ou Ctrl+Shift+Z para refazer). */
  alternativas?: readonly CombinacaoDeTeclas[];
  /**
   * Indica se o atalho dispara mesmo com o foco em um campo de texto (`input`, `textarea`, `contenteditable`).
   * Atalhos como `Ctrl+S`, `Ctrl+K` e `Esc` funcionam em campos; `Ctrl+Z` não intercepta edição nativa de texto.
   */
  funcionaEmCampo: boolean;
}

export interface EventoTecladoAtalho {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
  alvo?: AlvoDoTeclado | null;
}

/**
 * Handler de um atalho. Retornar `false` indica que o atalho não foi consumido naquele contexto
 * (preservando o comportamento padrão do navegador/campo). Retornar `true` ou `void` consome o evento.
 */
export type HandlerDeAtalho = (evento: EventoTecladoAtalho) => boolean | void;

export type MapaDeHandlersAtalho = Partial<Record<IdAtalhoDesktop, HandlerDeAtalho>>;

export interface OpcoesRegistroAtalhos {
  /** Quando `false`, o ouvinte não é registrado. Padrão: `true`. */
  ativo?: boolean;
  /** Sobrescreve a detecção automática de macOS (útil em testes). */
  mac?: boolean;
}

export const ROTULOS_CATEGORIA_ATALHO: Record<CategoriaDeAtalho, string> = {
  geral: 'Geral',
  navegacao: 'Navegação',
  editores: 'Editores',
  janelas: 'Abas e Janelas',
};

export const ORDEM_CATEGORIAS_ATALHO: readonly CategoriaDeAtalho[] = [
  'geral',
  'navegacao',
  'editores',
  'janelas',
];

export const CATALOGO_DE_ATALHOS: readonly DefinicaoDeAtalho[] = [
  {
    id: 'busca-global',
    categoria: 'geral',
    rotulo: 'Busca global',
    descricao: 'Abrir a busca rápida de telas e ações',
    windows: { tecla: 'k', primario: true },
    funcionaEmCampo: true,
  },
  {
    id: 'buscar-na-tela',
    categoria: 'geral',
    rotulo: 'Buscar nesta tela',
    descricao: 'Achar um texto na tela aberta (Enter vai ao próximo, Shift+Enter ao anterior)',
    windows: { tecla: 'f', primario: true },
    funcionaEmCampo: true,
  },
  {
    id: 'salvar-rascunho',
    categoria: 'editores',
    rotulo: 'Salvar rascunho',
    descricao: 'Salvar as alterações do rascunho atual',
    windows: { tecla: 's', primario: true },
    funcionaEmCampo: true,
  },
  {
    id: 'imprimir-pdf',
    categoria: 'geral',
    rotulo: 'Imprimir / Exportar PDF',
    descricao: 'Abrir impressão ou exportação em PDF da tela atual',
    windows: { tecla: 'p', primario: true },
    funcionaEmCampo: true,
  },
  {
    id: 'nova-aba',
    categoria: 'janelas',
    rotulo: 'Nova aba',
    descricao: 'Abrir uma nova aba na barra superior',
    windows: { tecla: 't', primario: true },
    funcionaEmCampo: true,
  },
  {
    id: 'fechar-janela',
    categoria: 'janelas',
    rotulo: 'Fechar aba ou janela',
    descricao: 'Fechar a aba ativa ou a janela auxiliar',
    windows: { tecla: 'w', primario: true },
    funcionaEmCampo: true,
  },
  {
    id: 'reabrir-aba',
    categoria: 'janelas',
    rotulo: 'Reabrir última aba fechada',
    descricao: 'Restaurar a aba mais recente fechada nesta janela',
    windows: { tecla: 't', primario: true, shift: true },
    funcionaEmCampo: true,
  },
  {
    id: 'proxima-aba',
    categoria: 'janelas',
    rotulo: 'Próxima aba',
    descricao: 'Alternar para a próxima aba à direita',
    windows: { tecla: 'tab', primario: true },
    funcionaEmCampo: true,
  },
  {
    id: 'aba-anterior',
    categoria: 'janelas',
    rotulo: 'Aba anterior',
    descricao: 'Alternar para a aba anterior à esquerda',
    windows: { tecla: 'tab', primario: true, shift: true },
    funcionaEmCampo: true,
  },
  {
    id: 'aba-1',
    categoria: 'janelas',
    rotulo: 'Ir para aba 1',
    descricao: 'Selecionar a primeira aba aberta',
    windows: { tecla: '1', primario: true },
    funcionaEmCampo: false,
  },
  {
    id: 'aba-2',
    categoria: 'janelas',
    rotulo: 'Ir para aba 2',
    descricao: 'Selecionar a segunda aba aberta',
    windows: { tecla: '2', primario: true },
    funcionaEmCampo: false,
  },
  {
    id: 'aba-3',
    categoria: 'janelas',
    rotulo: 'Ir para aba 3',
    descricao: 'Selecionar a terceira aba aberta',
    windows: { tecla: '3', primario: true },
    funcionaEmCampo: false,
  },
  {
    id: 'aba-4',
    categoria: 'janelas',
    rotulo: 'Ir para aba 4',
    descricao: 'Selecionar a quarta aba aberta',
    windows: { tecla: '4', primario: true },
    funcionaEmCampo: false,
  },
  {
    id: 'aba-5',
    categoria: 'janelas',
    rotulo: 'Ir para aba 5',
    descricao: 'Selecionar a quinta aba aberta',
    windows: { tecla: '5', primario: true },
    funcionaEmCampo: false,
  },
  {
    id: 'aba-6',
    categoria: 'janelas',
    rotulo: 'Ir para aba 6',
    descricao: 'Selecionar a sexta aba aberta',
    windows: { tecla: '6', primario: true },
    funcionaEmCampo: false,
  },
  {
    id: 'aba-7',
    categoria: 'janelas',
    rotulo: 'Ir para aba 7',
    descricao: 'Selecionar a sétima aba aberta',
    windows: { tecla: '7', primario: true },
    funcionaEmCampo: false,
  },
  {
    id: 'aba-8',
    categoria: 'janelas',
    rotulo: 'Ir para aba 8',
    descricao: 'Selecionar a oitava aba aberta',
    windows: { tecla: '8', primario: true },
    funcionaEmCampo: false,
  },
  {
    id: 'aba-9',
    categoria: 'janelas',
    rotulo: 'Ir para última aba',
    descricao: 'Selecionar a última aba aberta',
    windows: { tecla: '9', primario: true },
    funcionaEmCampo: false,
  },
  {
    id: 'desfazer',
    categoria: 'editores',
    rotulo: 'Desfazer',
    descricao: 'Desfazer a última ação no editor',
    windows: { tecla: 'z', primario: true },
    funcionaEmCampo: false,
  },
  {
    id: 'refazer',
    categoria: 'editores',
    rotulo: 'Refazer',
    descricao: 'Refazer a ação desfeita no editor',
    windows: { tecla: 'y', primario: true },
    macos: { tecla: 'z', primario: true, shift: true },
    alternativas: [{ tecla: 'z', primario: true, shift: true }],
    funcionaEmCampo: false,
  },
  {
    id: 'nova-janela',
    categoria: 'janelas',
    rotulo: 'Abrir tela em nova janela',
    descricao: 'Abrir a tela atual em uma janela auxiliar do desktop',
    windows: { tecla: 'n', primario: true },
    alternativas: [{ tecla: 'n', primario: true, shift: true }],
    funcionaEmCampo: true,
  },
  {
    id: 'zoom-mais',
    categoria: 'geral',
    rotulo: 'Aumentar zoom',
    descricao: 'Ampliar a escala da interface do desktop',
    windows: { tecla: '+', primario: true },
    alternativas: [
      { tecla: '=', primario: true },
      { tecla: '+', primario: true, shift: true },
    ],
    funcionaEmCampo: true,
  },
  {
    id: 'zoom-menos',
    categoria: 'geral',
    rotulo: 'Diminuir zoom',
    descricao: 'Reduzir a escala da interface do desktop',
    windows: { tecla: '-', primario: true },
    alternativas: [{ tecla: '_', primario: true, shift: true }],
    funcionaEmCampo: true,
  },
  {
    id: 'zoom-reset',
    categoria: 'geral',
    rotulo: 'Redefinir zoom (100%)',
    descricao: 'Restaurar o zoom padrão da janela',
    windows: { tecla: '0', primario: true },
    funcionaEmCampo: true,
  },
  {
    id: 'tela-cheia',
    categoria: 'janelas',
    rotulo: 'Alternar tela cheia',
    descricao: 'Entrar ou sair do modo tela cheia',
    windows: { tecla: 'f11' },
    funcionaEmCampo: true,
  },
  {
    id: 'guia-atalhos',
    categoria: 'geral',
    rotulo: 'Guia de atalhos de teclado',
    descricao: 'Abrir a lista pesquisável de atalhos disponíveis',
    windows: { tecla: '/', primario: true },
    alternativas: [{ tecla: 'f1' }],
    funcionaEmCampo: true,
  },
  {
    id: 'cancelar',
    categoria: 'geral',
    rotulo: 'Fechar ou cancelar',
    descricao: 'Fechar o painel, diálogo aberto ou cancelar a ação atual',
    windows: { tecla: 'escape' },
    funcionaEmCampo: true,
  },
  {
    id: 'ir-inicio',
    categoria: 'navegacao',
    rotulo: 'Ir para Início',
    descricao: 'Abrir o painel inicial da consultoria',
    windows: { tecla: '1', alt: true },
    funcionaEmCampo: false,
  },
  {
    id: 'ir-alunos',
    categoria: 'navegacao',
    rotulo: 'Ir para Alunos',
    descricao: 'Abrir a lista de alunos',
    windows: { tecla: '2', alt: true },
    funcionaEmCampo: false,
  },
  {
    id: 'ir-agenda',
    categoria: 'navegacao',
    rotulo: 'Ir para Agenda',
    descricao: 'Abrir a agenda da consultoria',
    windows: { tecla: '3', alt: true },
    funcionaEmCampo: false,
  },
  {
    id: 'ir-biblioteca',
    categoria: 'navegacao',
    rotulo: 'Ir para Biblioteca',
    descricao: 'Abrir a biblioteca de exercícios, alimentos e modelos',
    windows: { tecla: '4', alt: true },
    funcionaEmCampo: false,
  },
  {
    id: 'ir-financeiro',
    categoria: 'navegacao',
    rotulo: 'Ir para Financeiro',
    descricao: 'Abrir o controle financeiro da consultoria',
    windows: { tecla: '5', alt: true },
    funcionaEmCampo: false,
  },
  {
    id: 'confirmar-item',
    categoria: 'editores',
    rotulo: 'Confirmar ou adicionar item',
    descricao: 'Confirmar a edição ou adicionar o item atual no editor',
    windows: { tecla: 'enter', primario: true },
    funcionaEmCampo: true,
  },
];

const MAPA_CATALOGO = new Map<IdAtalhoDesktop, DefinicaoDeAtalho>(
  CATALOGO_DE_ATALHOS.map((item) => [item.id, item]),
);

/**
 * Detecta se o ambiente atual é macOS.
 * Quando `plataforma` é informada, avalia essa string (útil em testes).
 */
export function ehMacOS(plataforma?: string | null): boolean {
  if (plataforma !== undefined) {
    return ehMac(plataforma);
  }
  return sistemaDesktop() === 'macos';
}

export function obterDefinicaoAtalho(id: IdAtalhoDesktop): DefinicaoDeAtalho {
  const encontrado = MAPA_CATALOGO.get(id);
  if (!encontrado) {
    throw new Error(`Atalho desconhecido: ${id}`);
  }
  return encontrado;
}

function nomeExibicaoTecla(tecla: string, mac: boolean): string {
  const normalizada = tecla.toLowerCase();
  if (normalizada === 'escape') return 'Esc';
  if (normalizada === 'enter') return mac ? '↵' : 'Enter';
  if (normalizada === 'tab') return 'Tab';
  if (normalizada === 'f1') return 'F1';
  if (normalizada === 'f11') return 'F11';
  if (normalizada === '/') return '/';
  return tecla.toUpperCase();
}

function combinacaoPrincipal(definicao: DefinicaoDeAtalho, mac: boolean): CombinacaoDeTeclas {
  return mac && definicao.macos ? definicao.macos : definicao.windows;
}

/**
 * Retorna as teclas individuais de um atalho para exibição em badges (`<kbd>`).
 * Ex.: `['Ctrl', 'Shift', 'N']` no Windows ou `['⌘', '⇧', 'N']` no macOS.
 */
export function partesDoAtalho(
  atalho: IdAtalhoDesktop | DefinicaoDeAtalho,
  mac = ehMacOS(),
): string[] {
  const definicao = typeof atalho === 'string' ? obterDefinicaoAtalho(atalho) : atalho;
  const combo = combinacaoPrincipal(definicao, mac);
  const partes: string[] = [];

  if (combo.primario) {
    partes.push(mac ? '⌘' : 'Ctrl');
  }
  if (combo.alt) {
    partes.push(mac ? '⌥' : 'Alt');
  }
  if (combo.shift) {
    partes.push(mac ? '⇧' : 'Shift');
  }
  partes.push(nomeExibicaoTecla(combo.tecla, mac));
  return partes;
}

/**
 * Formata um atalho para exibição em dicas, menus e acessibilidade.
 * Ex.: `"Ctrl+K"` no Windows ou `"⌘K"` no macOS.
 */
export function formatarAtalho(
  atalho: IdAtalhoDesktop | DefinicaoDeAtalho,
  mac = ehMacOS(),
): string {
  const partes = partesDoAtalho(atalho, mac);
  return mac ? partes.join('') : partes.join('+');
}

function normalizarTeclaEvento(key: string): string {
  const lower = key.toLowerCase();
  if (lower === 'esc') return 'escape';
  return lower;
}

function combinaTeclas(
  evento: EventoTecladoAtalho,
  combo: CombinacaoDeTeclas,
  mac: boolean,
): boolean {
  const teclaEvento = normalizarTeclaEvento(evento.key);
  if (teclaEvento !== combo.tecla.toLowerCase()) {
    return false;
  }

  const primarioAtivo = mac ? Boolean(evento.metaKey) : Boolean(evento.ctrlKey);
  const outroPrimarioAtivo = mac ? Boolean(evento.ctrlKey) : Boolean(evento.metaKey);

  if (Boolean(combo.primario) !== primarioAtivo) {
    return false;
  }
  if (outroPrimarioAtivo) {
    return false;
  }
  if (Boolean(combo.shift) !== Boolean(evento.shiftKey)) {
    return false;
  }
  if (Boolean(combo.alt) !== Boolean(evento.altKey)) {
    return false;
  }
  return true;
}

/**
 * Resolve qual atalho do catálogo corresponde ao evento de teclado.
 * Respeita campos editáveis: atalhos com `funcionaEmCampo: false` retornam `null` quando o foco está em campo de texto.
 */
export function corresponderAtalho(
  evento: EventoTecladoAtalho,
  mac = ehMacOS(),
): DefinicaoDeAtalho | null {
  const emCampo = focoEmCampo(evento.alvo);

  for (const definicao of CATALOGO_DE_ATALHOS) {
    if (emCampo && !definicao.funcionaEmCampo) {
      continue;
    }

    const principal = combinacaoPrincipal(definicao, mac);
    if (combinaTeclas(evento, principal, mac)) {
      return definicao;
    }

    if (definicao.alternativas) {
      for (const alt of definicao.alternativas) {
        if (combinaTeclas(evento, alt, mac)) {
          return definicao;
        }
      }
    }
  }

  return null;
}

/**
 * Registra o ouvinte global de atalhos na fase de captura (`document.addEventListener('keydown', ..., true)`).
 * Fora da web (Android/iOS), retorna uma função de limpeza segura sem efeito.
 */
export function registrarAtalhosGlobais(
  handlers: MapaDeHandlersAtalho,
  opcoes: OpcoesRegistroAtalhos = {},
): () => void {
  const { ativo = true, mac = ehMacOS() } = opcoes;
  if (!ativo || Platform.OS !== 'web' || typeof document === 'undefined') {
    return () => {};
  }

  const aoTeclar = (e: KeyboardEvent) => {
    if (e.defaultPrevented) {
      return;
    }
    const alvo = e.target instanceof HTMLElement ? e.target : null;
    const evento: EventoTecladoAtalho = {
      key: e.key,
      ctrlKey: e.ctrlKey,
      metaKey: e.metaKey,
      shiftKey: e.shiftKey,
      altKey: e.altKey,
      alvo,
    };

    const atalho = corresponderAtalho(evento, mac);
    if (!atalho) {
      return;
    }

    const handler = handlers[atalho.id];
    if (!handler) {
      return;
    }

    const resultado = handler(evento);
    if (resultado !== false) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  document.addEventListener('keydown', aoTeclar, true);
  return () => {
    document.removeEventListener('keydown', aoTeclar, true);
  };
}

/**
 * Hook React para registrar atalhos globais do desktop enquanto o componente estiver montado e ativo.
 */
export function useAtalhosGlobais(
  handlers: MapaDeHandlersAtalho,
  ativo = true,
): void {
  const handlersRef = useRef(handlers);
  useEffect(() => {
    handlersRef.current = handlers;
  });

  useEffect(() => {
    if (!ativo || Platform.OS !== 'web') {
      return undefined;
    }
    const proxy: MapaDeHandlersAtalho = {};
    for (const item of CATALOGO_DE_ATALHOS) {
      proxy[item.id] = (evento) => {
        const atual = handlersRef.current[item.id];
        if (!atual) {
          return false;
        }
        return atual(evento);
      };
    }
    return registrarAtalhosGlobais(proxy, { ativo });
  }, [ativo]);
}
