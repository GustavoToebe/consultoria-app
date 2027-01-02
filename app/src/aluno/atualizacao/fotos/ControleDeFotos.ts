import { createContext, useContext } from 'react';

import type { Enquadramento, Tamanho } from '../../../dominio/enquadramento';
import type { Cobertura } from './aplicarAjuste';
import type { MotivoDaRecusa, OrigemDaFoto } from './prepararFoto';

/** Uma foto na tela: já enviada ao servidor (id) ou ainda no aparelho (nome do arquivo na pasta privada do app). */
export type ItemDeFoto = { tipo: 'enviada'; id: string } | { tipo: 'local'; nome: string };

/** A foto aberta no "Ajustar foto": recém-escolhida (dá para trocar) ou reaberta da lista. */
export interface FotoEmAjuste {
  /** Muda a cada foto: a folha começa do enquadramento original. */
  chave: string;
  perguntaId: string;
  /** `file:` (celular) ou `blob:`/`data:` (web) da foto já reduzida e sem EXIF. */
  uri: string;
  podeTrocar: boolean;
}

/**
 * Ajuste da foto antes do envio (o recorte é feito no aparelho). A pergunta abre a folha quando `emAndamento` é dela.
 * Sem isto (anamnese pelo link), a foto entra como foi escolhida e a lista não mostra "Ajustar".
 */
export interface AjusteDasFotos {
  emAndamento: FotoEmAjuste | null;
  /** Reabre uma foto da lista (a enviada é baixada; precisa de internet). */
  abrir: (perguntaId: string, item: ItemDeFoto) => Promise<void>;
  /**
   * `tamanho` = o da foto lida na prévia; `null` (não carregou) usa a foto como está. `cobertura` = tarjas a pintar no
   * aparelho (com elas, nunca sobe a foto sem pintar).
   */
  usar: (tamanho: Tamanho | null, enquadramento: Enquadramento, cobertura?: Cobertura | null) => Promise<void>;
  trocar: () => Promise<void>;
  /** "Trocar" na lista: escolhe outra foto, que passa pelo ajuste e entra no lugar desta; a antiga só sai depois. */
  trocarItem: (perguntaId: string, item: ItemDeFoto, origem: OrigemDaFoto) => Promise<void>;
  /** Descarta a foto em ajuste (recém-escolhida não entra; reaberta fica como estava). */
  fechar: () => void;
}

/** Por que a última foto não entrou, na pergunta em que aconteceu (fica perto da foto até a próxima tentativa). */
export interface ErroDaFoto {
  perguntaId: string;
  texto: string;
  motivo?: MotivoDaRecusa;
  /** A foto que estava sendo trocada: a nova tentativa troca a mesma, em vez de acrescentar outra. */
  trocando?: ItemDeFoto;
}

/**
 * O que a pergunta FOTOS precisa do formulário da atualização do aluno. Sem este contexto (tela do treinador) a pergunta
 * só mostra as fotos enviadas.
 */
export interface ControleDeFotos {
  usuarioId: string;
  /** `null` = ainda não se sabe (primeira abertura sem internet); `false` = desligado no servidor. */
  habilitado: boolean | null;
  /** Teto do servidor por pergunta; cada pergunta pode aceitar menos (`fotosAceitas`). */
  maximoPorPergunta: number;
  online: boolean;
  /** Celular: guarda a foto no aparelho e sobe no envio. Web: precisa de internet e sobe na hora. */
  guardaNoAparelho: boolean;
  /** O aluno pode mexer nas fotos (atualização aberta e liberada). */
  editavel: boolean;
  ocupado: boolean;
  locais: Readonly<Record<string, string[]>>;
  /** `limite`: fotos que esta pergunta aceita (o `max` dela, já limitado pelo teto do servidor). */
  anexar: (perguntaId: string, origem: OrigemDaFoto, limite: number) => Promise<void>;
  remover: (perguntaId: string, item: ItemDeFoto) => Promise<void>;
  ajuste?: AjusteDasFotos;
  /** Recusa da foto (formato, tamanho, leitura, cobrir ou subir); sem ela, nula. */
  erroDaFoto?: ErroDaFoto | null;
  /** Anamnese pelo link: as respostas só vivem na página, então o aviso não manda fechar o app. */
  semRascunho?: boolean;
  /** Página pública da anamnese (sem login): baixa a miniatura da foto enviada pelo código do link, não por `/aluno/fotos`. */
  carregarEnviada?: (id: string) => Promise<Blob>;
}

export const ContextoDeFotos = createContext<ControleDeFotos | null>(null);
export const useControleDeFotos = () => useContext(ContextoDeFotos);
