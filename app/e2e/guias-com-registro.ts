import type { TreinoAtual } from '../src/api/tipos';

/**
 * Desde 16/12 aquecimento e preparação são só guia por padrão (`ehSerieSomenteGuia`): o aluno lê e não registra. Os specs que
 * registram essas séries ligam, no plano fictício, o "Pedir registro de carga e repetições" do tipo (`somenteGuia: false`).
 * Muda o próprio objeto: vale para as rotas falsas já montadas sobre ele.
 */
export function pedirRegistroNasGuias(treino: TreinoAtual | null | undefined): void {
  const metodologia = treino!.conteudo.metodologia!;
  metodologia.configuracao = {
    ...metodologia.configuracao,
    tipos: metodologia.configuracao.tipos.map((t) => (t.papel === 'AQUECIMENTO' || t.papel === 'PREPARACAO' ? { ...t, somenteGuia: false } : t)),
  };
}
