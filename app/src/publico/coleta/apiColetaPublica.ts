import { anexarFoto, type FotoParaEnviar } from '../../aluno/atualizacao/fotos/enviarFotoDoAparelho';
import type { ConviteDeColeta, EnvioDaColeta, FormularioExternoDeColeta, VistaDaFoto } from '../../api/avaliacaoFisicaTipos';
import { requisicao } from '../../api/cliente';

/**
 * Rotas públicas da coleta por convite (`/coleta-de-avaliacao#codigo=...`): sem login e sem renovar a sessão (`semRenovar`).
 * O código e a confirmação de identidade vão SEMPRE no corpo ou no multipart, nunca no caminho nem na busca, e nunca são
 * guardados nem logados. Convite inexistente, vencido, usado ou esgotado: o mesmo 404. Confirmação errada: 422
 * `CONFIRMACAO_INCORRETA`; 429 com `Retry-After`.
 */
const RAIZ = '/publico/coletas-de-avaliacao';

export const consultarConvite = (codigo: string) =>
  requisicao<ConviteDeColeta>(`${RAIZ}/consultar`, { metodo: 'POST', corpo: { codigo }, semRenovar: true });

export const abrirConvite = (codigo: string, confirmacao: string) =>
  requisicao<FormularioExternoDeColeta>(`${RAIZ}/abrir`, { metodo: 'POST', corpo: { codigo, confirmacao }, semRenovar: true });

export async function enviarFotoDoConvite(codigo: string, confirmacao: string, vista: VistaDaFoto, foto: FotoParaEnviar): Promise<string> {
  const dados = new FormData();
  dados.append('codigo', codigo);
  dados.append('confirmacao', confirmacao);
  dados.append('vista', vista);
  await anexarFoto(dados, foto);
  return (await requisicao<{ id: string }>(`${RAIZ}/fotos`, { metodo: 'POST', corpoBruto: dados, semRenovar: true, limiteMs: 60000 })).id;
}

export const enviarConvite = (codigo: string, confirmacao: string, envio: EnvioDaColeta) =>
  requisicao<void>(`${RAIZ}/enviar`, { metodo: 'POST', corpo: { codigo, confirmacao, ...envio }, semRenovar: true });
