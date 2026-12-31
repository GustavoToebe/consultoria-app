import { CapaDoVideo } from '../../comunidade/CapaDoVideo';

/** O exercício não tem capa nossa (`capaId` nulo): a `CapaDoVideo` nunca chama isto. */
const SEM_CAPA = () => Promise.reject(new Error('Exercício sem capa.'));

/**
 * Vídeo do exercício embutido em 16:9 na largura da coluna, a mesma peça da Comunidade (`comunidade/CapaDoVideo`): o
 * YouTube só monta depois do toque em "Assistir aqui" (`youtube-nocookie`, sem token nem cookie nosso) e "Abrir no YouTube"
 * continua, fora do app. Import direto (sem `lazy`): na academia, um pedaço que não baixa derrubaria a tela do treino.
 */
export function VideoDoExercicio({ videoUrl, nome, aoAbrirFora }: { videoUrl: string; nome: string; aoAbrirFora: (url: string) => void }) {
  return <CapaDoVideo videoUrl={videoUrl} titulo={nome} capaId={null} baixarCapa={SEM_CAPA} aoAbrirFora={aoAbrirFora} />;
}
