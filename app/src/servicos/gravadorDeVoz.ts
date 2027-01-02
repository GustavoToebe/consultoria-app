import { VozRecusada } from '../dominio/gravacaoDeVoz';

export interface GravacaoEmCurso {
  /** O áudio como o navegador gravou, quando a gravação para: por `parar` ou porque o microfone sumiu. */
  terminou: Promise<Blob>;
  /** Para e solta o microfone. Pode ser chamado de novo. */
  parar: () => void;
}

/*
 * shortcut: gravar só na web (`gravadorDeVoz.web.ts`, MediaRecorder); no app instalado o botão não aparece. Trocar quando houver
 * APK novo (pede `expo-audio` e a permissão do microfone).
 */
export const gravaVoz = false;
export const gravar = async (): Promise<GravacaoEmCurso> => { throw new VozRecusada('sem-opus'); };
export const prepararVoz = async (_bruto: Blob): Promise<Blob> => { throw new VozRecusada('preparo'); };
