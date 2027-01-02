/** No app do celular não há a janela da Meta: o número é conectado pelo navegador (`cadastroDaMeta.web.ts`). */
import type { ResultadoDoCadastro } from './cadastroDaMetaTipos';

export const podeCadastrarAqui = (): boolean => false;
export const prepararCadastro = (_appId: string): Promise<void> => Promise.reject(new Error('Conecte pelo navegador.'));
export const abrirCadastro = (_configId: string): Promise<ResultadoDoCadastro | null> => Promise.reject(new Error('Conecte pelo navegador.'));
