import { baixarOriginal } from './baixarOriginal';

/** Celular: o app não desenha PDF; ele abre pelo compartilhar do sistema (o mesmo temporário do "Baixar o original"). */
export const verPdf = (ler: () => Promise<Blob>): Promise<void> => baixarOriginal(ler, 'PDF');
