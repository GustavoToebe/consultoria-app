/*
 * shortcut: no app instalado o vídeo do exercício toca sempre pela internet; a cópia no aparelho é só da web
 * (`videosGuardados.web.ts`). Trocar quando houver APK novo (pasta fora do backup, como em `arquivoDeMidia.ts`).
 */
export const lerVideoGuardado = async (_usuarioId: string, _videoId: string): Promise<Blob | null> => null;
export const baixarEGuardarVideo = async (_usuarioId: string, _videoId: string, _url: string): Promise<Blob | null> => null;
export const conciliarVideosGuardados = async (_usuarioId: string, _emUso: readonly string[]): Promise<void> => undefined;
export const apagarVideosGuardados = async (_usuarioId: string): Promise<void> => undefined;
