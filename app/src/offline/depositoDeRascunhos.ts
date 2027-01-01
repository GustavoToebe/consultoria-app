import type { Desafio } from '../api/comunidadeTipos';
import type { MidiaEscolhida } from '../dominio/salvarTreino';

/** O rascunho da tentativa como vai ao aparelho; o vídeo vai como arquivo (`arquivo`), o `blob:` morre ao recarregar. */
export interface RascunhoGuardado {
  usuarioId: string;
  desafioId: string;
  id: string;
  cargaKg: number | null;
  repeticoes: number | null;
  video: Omit<MidiaEscolhida, 'uri'> | null;
  desafio: Desafio;
  /** Última gravação: depois de `DIAS_FILA_RETIDA` o registro sai. */
  guardadoEm: number;
}

// shortcut: no celular o rascunho vale só enquanto o app está aberto (o app de loja está aposentado, todos usam o
// navegador). Se voltar a existir, gravar o registro e copiar o vídeo para a pasta privada.
export const gravarNoDeposito = async (_r: RascunhoGuardado): Promise<void> => undefined;
export const lerDoDeposito = async (_usuarioId: string): Promise<RascunhoGuardado[]> => [];
export const apagarDoDeposito = async (_usuarioId: string, _desafioId?: string): Promise<void> => undefined;
export const esvaziarDeposito = async (): Promise<void> => undefined;
export const apagarRascunhosVencidos = async (): Promise<void> => undefined;
