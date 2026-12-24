import { baixarFotoAntiga, baixarFotoDaAnamnese, baixarFotoDoTreinador } from '../api/rotas';
import type { FotoDaLinha } from '../api/tipos';

/** A equipe vendo uma foto da linha do tempo, pela rota da origem dela: ver não é baixar (sem `FOTO_BAIXADA` na auditoria). */
export function verFotoDoAluno(alunoId: string, foto: Pick<FotoDaLinha, 'fotoId' | 'origem' | 'origemId'>): Promise<Blob> {
  if (foto.origem === 'HISTORICO') return baixarFotoAntiga(alunoId, foto.fotoId);
  return foto.origem === 'ANAMNESE' ? baixarFotoDaAnamnese(foto.origemId, foto.fotoId) : baixarFotoDoTreinador(foto.origemId, foto.fotoId);
}
