import { ErroApi, erroApiDaResposta, MENSAGEM_SEM_CONEXAO } from '@plataforma/web';
import { Platform } from 'react-native';

import { anexarFoto, type FotoParaEnviar } from '../../aluno/atualizacao/fotos/enviarFotoDoAparelho';
import { requisicao, urlDaApi } from '../../api/cliente';
import type { ConteudoQuestionario, Marca, RespostasAtualizacao } from '../../api/tipos';

/**
 * Rotas públicas da anamnese por link de uso único (`/anamnese#codigo=...`, D8 e D9 de `docs/planos/onboarding-otp-anamnese-04-12.md`):
 * sem login e sem renovar a sessão (`semRenovar`). O código vai SEMPRE no corpo, no campo do multipart ou no cabeçalho
 * `X-Anamnese-Codigo`, nunca no caminho nem na busca (log de acesso, histórico, prévia de link), e nunca é guardado nem logado.
 * Código inexistente, já usado ou de anamnese dispensada: o mesmo 404. 409 `ANAMNESE_VERSAO_DIFERENTE`; 422 `ANAMNESE_INVALIDA`
 * (`fieldErrors` por pergunta); 422 `FOTOS_LIMITE_ANAMNESE`/`FOTOS_LIMITE_DIARIO`; 429 com `Retry-After`.
 */

/** O que o link mostra: a marca, o primeiro nome e as perguntas. Nunca respostas salvas nem dado do cadastro. */
export interface AnamnesePublica {
  consultoria: Marca;
  primeiroNome: string | null;
  anamneseId: string;
  questionarioVersaoId: string;
  modelo: ConteudoQuestionario;
  fotosHabilitadas: boolean;
}

const seg = (valor: string) => encodeURIComponent(valor);

export const consultarAnamnesePublica = (codigo: string) =>
  requisicao<AnamnesePublica>('/publico/anamneses/consultar', { metodo: 'POST', corpo: { codigo }, semRenovar: true });

/** Imagem de referência de uma pergunta ou opção citada na versão desta anamnese. */
export const imagemDaAnamnesePublica = (codigo: string, imagemId: string) =>
  requisicao<Blob>(`/publico/anamneses/imagens/${seg(imagemId)}`, { metodo: 'POST', corpo: { codigo }, semRenovar: true, binario: true, limiteMs: 30000 });

/** Sobe uma foto JPEG já reduzida (sem EXIF) para esta anamnese e devolve o id, que vai na resposta da pergunta FOTOS. */
export async function enviarFotoDaAnamnesePublica(codigo: string, foto: FotoParaEnviar): Promise<string> {
  const dados = new FormData();
  dados.append('codigo', codigo);
  await anexarFoto(dados, foto);
  return (await requisicao<{ id: string }>('/publico/anamneses/fotos', { metodo: 'POST', corpoBruto: dados, semRenovar: true, limiteMs: 60000 })).id;
}

/**
 * Remove uma foto ainda não enviada. O código vai no cabeçalho, que o `requisicao` não sabe mandar: por isso o `fetch` direto, à
 * própria API, sem token nem cookie (rota pública).
 */
// shortcut: fetch à parte só por causa do cabeçalho; trocar por `requisicao` quando o `Opcoes` de `api/cliente.ts` aceitar cabeçalhos.
export async function removerFotoDaAnamnesePublica(codigo: string, fotoId: string): Promise<void> {
  const controle = new AbortController();
  const limite = setTimeout(() => controle.abort(), 15000);
  let resposta: Response;
  try {
    resposta = await fetch(urlDaApi(`/publico/anamneses/fotos/${seg(fotoId)}`), {
      method: 'DELETE',
      headers: { Accept: 'application/json', 'X-Treinos-Cliente': Platform.OS === 'web' ? 'web' : 'nativo', 'X-Anamnese-Codigo': codigo },
      credentials: 'omit',
      signal: controle.signal,
    });
  } catch {
    throw new ErroApi(0, 'SEM_CONEXAO', MENSAGEM_SEM_CONEXAO);
  } finally {
    clearTimeout(limite);
  }
  if (resposta.ok) return;
  let corpo: unknown;
  try { corpo = await resposta.json(); } catch { corpo = undefined; }
  throw erroApiDaResposta(resposta.status, corpo);
}

export const enviarAnamnesePublica = (codigo: string, questionarioVersaoId: string, respostas: RespostasAtualizacao) =>
  requisicao<void>('/publico/anamneses/enviar', { metodo: 'POST', corpo: { codigo, questionarioVersaoId, respostas }, semRenovar: true });
