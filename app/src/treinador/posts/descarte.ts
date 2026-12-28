import { listarPosts } from '../../api/posts';

let emCurso: Promise<unknown> = Promise.resolve();

/** "Sair sem salvar" de um post que só existia por causa de uma imagem ou do texto com IA. A lista espera ele sumir. */
export function apagarAoSair(apagar: Promise<void>, aoFalhar: () => void): void {
  emCurso = apagar.catch(aoFalhar);
}

export const listarDepoisDoDescarte = () => emCurso.then(listarPosts);
