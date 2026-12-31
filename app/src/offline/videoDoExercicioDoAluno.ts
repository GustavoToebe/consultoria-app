import { ErroApi } from '../api/cliente';
import { linkDoVideoDoExercicioDoAluno } from '../api/rotas';
import { baixarEGuardarVideo, lerVideoGuardado } from './videosGuardados';

/** No toque: a cópia do aparelho; sem ela, baixa uma vez e guarda; se o bucket não deixar ler, toca pelo endereço. */
export async function abrirVideoDoExercicio(usuarioId: string, exercicioId: string, videoId: string): Promise<Blob | { url: string }> {
  const guardado = await lerVideoGuardado(usuarioId, videoId);
  if (guardado) return guardado;
  const link = await linkDoVideoDoExercicioDoAluno(exercicioId).catch((erro: unknown) => {
    if (erro instanceof ErroApi && erro.semConexao) throw new ErroApi(0, null, 'Sem internet. Este vídeo ainda não foi guardado neste aparelho.');
    if (erro instanceof ErroApi && erro.status === 404) throw new ErroApi(404, erro.codigo, 'Este vídeo não está mais disponível.');
    throw erro;
  });
  return (await baixarEGuardarVideo(usuarioId, link.videoId, link.url)) ?? { url: link.url };
}
