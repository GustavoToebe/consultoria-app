import type { Locator, Page } from '@playwright/test';

import type { EuResponse } from '../../src/api/tipos';
import type { RespostasApi } from '../api-falsa';
import type { Resolucao } from './base';

/**
 * Uma rota do painel do treinador no teste-guarda "sem faixa vazia" (`e2e/sem-faixa-vazia/guarda.ts`).
 * Uma rota de arquivo com parâmetro (`[id]`, `[item]`) pode ter várias entradas (um caminho por tipo de conteúdo).
 */
export interface RotaDoPainel {
  /** Arquivo da rota em `src/app`, sem extensão: `treinador/alunos/[id]`. Entra na conferência com a árvore do expo-router. */
  arquivo: string;
  /** Nome curto da linha na tabela de sobras. */
  nome: string;
  /** Endereço aberto no navegador (com dados fictícios do `api`). */
  caminho: string;
  /** Respostas da API falsa desta rota, somadas à base do painel (`PAINEL_BASE`). Só dados fictícios, com volume que preencha a tela. */
  api?: RespostasApi;
  /** Ajustes do `GET /eu` (permissões e funcionalidades além do acesso total da base). */
  eu?: Partial<EuResponse>;
  /**
   * Prova de que a tela abriu com conteúdo (não o erro nem o vazio): um texto ou expressão procurado em qualquer elemento
   * visível, ou uma função que devolve o `Locator` (para exigir um título, por exemplo, quando o mesmo texto está no menu).
   */
  pronta: string | RegExp | ((page: Page) => Locator);
  /**
   * Folha ou modal aberto depois do `pronta` (11/12, a folha do exercício da Biblioteca): `abrir` o abre e espera o conteúdo,
   * e a faixa interna e as colunas que acabam cedo são medidas DENTRO de `seletor` (a rolagem do corpo da folha), não na
   * página atrás. A sobra das bordas continua sendo a da página.
   */
  modal?: { abrir: (page: Page) => Promise<void>; seletor: string };
  /** Prepara a página antes de abrir (armazenamento, relógio). */
  preparar?: (page: Page) => Promise<void>;
  /** Depois de abrir: chega à parte da tela que é um estado dela, sem endereço próprio (o editor de layout, aberto pela lista). */
  abrir?: (page: Page) => Promise<void>;
  /**
   * Um passo na tela depois de ela abrir e antes de medir (11/12): abrir um item para medir o item aberto, que tem faixa
   * vazia própria (os campos na metade esquerda) e não aparece na tela recém-aberta.
   */
  depoisDeAbrir?: (page: Page) => Promise<void>;
  /**
   * Exceção da regra 4 (tela pública sem menu, modal, folha, diálogo, redirecionamento): a rota só conta como coberta, a
   * sobra não é medida. O motivo é obrigatório e aparece na tabela.
   */
  excecao?: string;
  /**
   * Com `excecao`: a exceção cobre só a sobra (texto corrido com largura de leitura, por exemplo). A tela abre e a conferência
   * de que nada vaza para o lado (rolagem horizontal) continua valendo. Sem isto, a exceção pula a rota (redirecionamento).
   */
  soASobra?: boolean;
  /**
   * Segunda medida (`faixas.ts`, 08/12): faixa vazia POR DENTRO da área que esta rota tem por decisão (painel de detalhe à
   * espera de uma escolha, coluna de filtros curta). O motivo é obrigatório e aparece na tabela; sem isto, qualquer faixa
   * interna reprova a rota. Não vale para a sobra das bordas (essa é `excecao`).
   */
  faixaAceita?: string;
  /**
   * Como `faixaAceita`, mas só numa resolução e num estado do menu (chave `'1366×768 · recolhido'`, valor = motivo): a faixa
   * no limite de uma combinação não esconde uma regressão nas outras.
   */
  faixaAceitaEm?: Record<string, string>;
  /**
   * Quarta medida (`base-da-janela.ts`, 11/12): a área de trabalho do editor vai até a base da janela (plano novo), nenhuma
   * caixa rola por dentro cortando o conteúdo havendo espaço e toda que rola tem a barra fina do app. Soma-se às outras três.
   */
  ateABase?: boolean;
  /**
   * Resoluções medidas além das cinco de sempre, só nesta rota (11/12: a revisão da atualização também em 1024×768 e
   * 1366×650, notebook pequeno e com pouca altura).
   */
  resolucoesExtras?: Resolucao[];
  /**
   * A tela guarda o que calculou num tamanho (não acompanha o redimensionamento): o guarda a reabre em cada um. Diga o porquê
   * no comentário da entrada. Rota com `depoisDeAbrir` ou `modal` já reabre sem isto.
   */
  reabrirAoRedimensionar?: boolean;
}
